# =============================================================================
# AI-АГЕНТ: ПАРСЕР НОВОСТЕЙ ТГТУ (ФИНАЛЬНАЯ ВЕРСИЯ С ТОЧНЫМИ СЕЛЕКТОРАМИ)
# =============================================================================
# Этот скрипт:
# 1. Заходит на страницу рубрики новостей: https://press.tstu.ru/category/news/
# 2. Находит ссылки на отдельные новости.
# 3. Для каждой новости проверяет дату (берем только за последние 7 дней).
# 4. Проверяет наличие ключевых слов в заголовке. Если их нет — загружает 
#    полную страницу новости и ищет в основном тексте.
# 5. Проверяет, нет ли уже такой новости в базе (по URL или хешу заголовка).
# 6. Сохраняет подходящие новости в Supabase со статусом 'pending' для вашего утверждения.
# =============================================================================

import os
import re
import requests
from bs4 import BeautifulSoup
from supabase import create_client, Client
from dotenv import load_dotenv
from datetime import datetime, timedelta, timezone
import hashlib
import json

# =============================================================================
# 1. НАСТРОЙКА: Загрузка секретов из файла .env
# =============================================================================
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("❌ ОШИБКА: Не найдены SUPABASE_URL или SUPABASE_KEY в файле .env!")
    print("   Пожалуйста, создайте файл .env рядом с этим скриптом и добавьте туда ключи.")
    exit(1)

# Инициализация клиента Supabase для работы с базой данных
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# =============================================================================
# 2. НАСТРОЙКА: Регулярное выражение для поиска ключевых слов
# =============================================================================
# \w+ означает "одна или более букв", что ловит все падежи:
# международный, международного, международным, иностранные, иностранного, фмо и т.д.
# \b означает границу слова, чтобы "фмо" не нашлось внутри другого слова.
KEYWORD_PATTERN = re.compile(r'(международн\w+|иностранн\w+|\bфмо\b)', re.IGNORECASE)

# =============================================================================
# 3. НАСТРОЙКА: Временной диапазон (последние 7 дней)
# =============================================================================
DAYS_TO_PARSE = 7
# Делаем дату "наивной" (без часового пояса) для простого сравнения
CUTOFF_DATE = (datetime.now() - timedelta(days=DAYS_TO_PARSE)).replace(tzinfo=None)


def find_keywords(text):
    """
    Ищет в тексте ключевые слова и возвращает список уникальных найденных слов в нижнем регистре.
    """
    if not text:
        return []
    matches = KEYWORD_PATTERN.findall(text)
    # set() убирает дубликаты, lower() приводит к нижнему регистру для единообразия
    return list(set([m.lower() for m in matches]))


def parse_date_from_time_tag(soup):
    """
    Извлекает дату из тега <time datetime="...">, который использует WordPress.
    Возвращает объект datetime или None, если тег не найден.
    """
    time_tag = soup.find('time')
    if time_tag and time_tag.has_attr('datetime'):
        try:
            # Пример строки: "2026-12-11T14:41:03+03:00"
            date_str = time_tag['datetime']
            # Преобразуем в объект datetime и убираем часовой пояс для простого сравнения
            dt = datetime.fromisoformat(date_str).replace(tzinfo=None)
            return dt
        except (ValueError, TypeError):
            pass
    return None


def create_title_hash(title):
    """
    Создает MD5-хеш заголовка для надежной проверки на дубликаты.
    Даже если URL немного изменится, хеш одинакового заголовка останется прежним.
    """
    normalized = title.lower().strip()
    return hashlib.md5(normalized.encode('utf-8')).hexdigest()


def is_already_in_database(url, title):
    """
    Проверяет, есть ли уже такая новость в базе данных Supabase.
    """
    # Проверка 1: по точному URL
    result_by_url = supabase.table('news_queue').select('id').eq('original_url', url).execute()
    if len(result_by_url.data) > 0:
        return True
    
    # Проверка 2: по хешу заголовка
    title_hash = create_title_hash(title)
    result_by_title = supabase.table('news_queue').select('id').eq('title_hash', title_hash).execute()
    if len(result_by_title.data) > 0:
        return True
    
    return False


def scrape_tstu_news():
    """
    Основная функция парсинга.
    """
    print("🔍 Начинаю парсинг сайта press.tstu.ru...")
    print(f"📅 Ищу новости за последние {DAYS_TO_PARSE} дней (с {CUTOFF_DATE.strftime('%Y-%m-%d')})")
    
    # Начинаем со страницы рубрики "Новости", там их больше всего
    url = "https://press.tstu.ru/category/news/"
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    
    try:
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()
    except requests.RequestException as e:
        print(f"❌ Не удалось загрузить страницу новостей: {e}")
        return
    
    soup = BeautifulSoup(response.text, 'html.parser')
    
    # Ищем все ссылки на новости. В темах WordPress Gutenberg заголовки новостей 
    # обычно имеют класс 'wp-block-post-title', а внутри них находится тег <a>.
    # Мы ищем заголовки h2, h3, h4, h5, h6 с этим классом.
    article_links = soup.select('h2.wp-block-post-title a, h3.wp-block-post-title a, h4.wp-block-post-title a, h5.wp-block-post-title a, h6.wp-block-post-title a')
    
    print(f"📄 Найдено {len(article_links)} превью новостей на странице. Анализирую...")
    
    added_count = 0
    skipped_old = 0
    skipped_duplicate = 0
    skipped_no_keywords = 0
    
    for link_tag in article_links:
        title = link_tag.get_text(strip=True)
        href = link_tag['href']
        
        # Пропускаем слишком короткие или некорректные ссылки
        if len(title) < 15 or not href.startswith('http'):
            continue
        
        # =====================================================================
        # ШАГ 1: Проверка даты (чтобы не парсить старые новости)
        # =====================================================================
        # Мы можем попытаться найти дату прямо в превью, поднявшись к родительскому блоку
        parent_block = link_tag.find_parent(class_=re.compile('wp-block-post|wp-block-query-loop'))
        news_date = None
        if parent_block:
            news_date = parse_date_from_time_tag(parent_block)
        
        # Если дату не нашли в превью, или она старше 7 дней — пропускаем
        if news_date and news_date < CUTOFF_DATE:
            skipped_old += 1
            continue
            
        # =====================================================================
        # ШАГ 2: Проверка на дубликаты в базе данных
        # =====================================================================
        if is_already_in_database(href, title):
            skipped_duplicate += 1
            continue
        
        # =====================================================================
        # ШАГ 3: Проверка ключевых слов и извлечение полных данных
        # =====================================================================
        matches = find_keywords(title)
        
        # Если ключевых слов нет в заголовке ИЛИ дата не была найдена в превью,
        # загружаем полную страницу, чтобы найти дату, картинку и проверить текст.
        image_url = ""
        clean_text = title
        
        if not matches or not news_date:
            try:
                print(f"   ⏳ Загружаю полную страницу: {href}")
                full_response = requests.get(href, headers=headers, timeout=15)
                full_response.raise_for_status()
                full_soup = BeautifulSoup(full_response.text, 'html.parser')
                
                # 1. ИЗВЛЕЧЕНИЕ ДАТЫ (если еще не нашли)
                if not news_date:
                    script_tag = full_soup.find('script', type='application/ld+json')
                    if script_tag:
                        try:
                            import json
                            data = json.loads(script_tag.string)
                            date_str = None
                            if isinstance(data, dict):
                                if 'datePublished' in data:
                                    date_str = data['datePublished']
                                elif '@graph' in data:
                                    for item in data['@graph']:
                                        if 'datePublished' in item:
                                            date_str = item['datePublished']
                                            break
                            
                            if date_str:
                                news_date = datetime.fromisoformat(date_str).replace(tzinfo=None)
                                print(f"   📅 Дата найдена в JSON-LD: {news_date.strftime('%Y-%m-%d')}")
                        except Exception:
                            pass
                    
                    if not news_date:
                        time_tag = full_soup.find('time', attrs={'datetime': True})
                        if time_tag:
                            try:
                                news_date = datetime.fromisoformat(time_tag['datetime']).replace(tzinfo=None)
                                print(f"   📅 Дата найдена в теге <time>: {news_date.strftime('%Y-%m-%d')}")
                            except Exception:
                                pass

                # Если дату так и не нашли — пропускаем, чтобы не засорять базу некорректными данными
                if not news_date:
                    print(f"   ⚠️ Не удалось определить дату новости, пропускаем.")
                    continue

                # Проверяем дату еще раз на случай, если в превью она отсутствовала
                if news_date < CUTOFF_DATE:
                    print(f"   ⏭️ Пропущено: новость старше {DAYS_TO_PARSE} дней")
                    skipped_old += 1
                    continue

                # 2. ИЗВЛЕЧЕНИЕ КАРТИНКИ
                img_tag = full_soup.select_one('figure.wp-block-post-featured-image img')
                if not img_tag:
                    img_tag = full_soup.find('img', class_=re.compile(r'wp-post-image|attachment-post-thumbnail'))
                if not img_tag:
                    content_div_for_img = full_soup.find(class_=re.compile(r'entry-content|wp-block-post-content'))
                    if content_div_for_img:
                        img_tag = content_div_for_img.find('img')
                if not img_tag:
                    for img in full_soup.find_all('img'):
                        src = img.get('src', '')
                        if '/uploads/' in src and 'logo' not in src.lower() and 'icon' not in src.lower():
                            img_tag = img
                            break

                if img_tag and img_tag.has_attr('src'):
                    image_url = img_tag['src']
                    print(f"   🖼️ Картинка найдена: {image_url[:60]}...")
                else:
                    print(f"   ⚠️ Картинка не найдена на странице!")

                # 3. ИЗВЛЕЧЕНИЕ ТЕКСТА
                content_div = full_soup.find(class_=re.compile(r'entry-content|wp-block-post-content'))
                if content_div:
                    for tag in content_div.find_all(['p', 'blockquote', 'h2', 'h3', 'h4', 'br']):
                        tag.append('\n')
                    raw_text = content_div.get_text(separator='', strip=True)
                    clean_text = re.sub(r'\n{3,}', '\n\n', raw_text).strip()
                    print(f"   📝 Текст извлечен, длина: {len(clean_text)} симв.")
                else:
                    clean_text = full_soup.get_text(separator='\n', strip=True)
                
                # Повторная проверка ключевых слов в полном тексте (если не нашли в заголовке)
                if not matches:
                    matches = find_keywords(clean_text)
                
            except requests.RequestException as e:
                print(f"   ❌ Ошибка загрузки страницы {href}: {e}")
                continue
        # =====================================================================
        # ШАГ 4: ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ! СОХРАНЯЕМ В БАЗУ ДАННЫХ
        # =====================================================================
        if matches:
            print(f"✅ Найдена подходящая новость: {title[:60]}...")
            print(f"   Дата: {news_date.strftime('%Y-%m-%d') if news_date else 'неизвестно'}")
            print(f"   Ключевые слова: {', '.join(matches)}")
            
            try:
                # 1. Сохраняем новость в news_queue
                news_result = supabase.table('news_queue').insert({
                    'source': 'tstu',
                    'original_url': href,
                    'title': title,
                    'title_hash': create_title_hash(title),
                    'image_url': image_url,
                    'content': clean_text[:2000],
                    'matched_keywords': ', '.join(matches),
                    'status': 'pending',
                    'news_date': news_date.isoformat() if news_date else None
                }).execute()
                
                # 2. СОЗДАЁМ ЗАДАЧУ для личного кабинета
                if news_result.data and len(news_result.data) > 0:
                    news_id = news_result.data[0]['id']
                    task_title = f"Утвердить публикацию: {title[:80]}"
                    
                    supabase.table('tasks').insert({
                        'news_id': news_id,
                        'title': task_title,
                        'description': f"AI-агент нашёл новость с ключевыми словами: {', '.join(matches)}.",
                        'source_url': href,
                        'status': 'pending',
                        'priority': 'normal',
                        'category': 'social_media',
                    }).execute()
                    
                    print(f"   📋 Создана задача в tasks")
                    added_count += 1
                else:
                    print(f"   ⚠️ Новость сохранена, но задача не создана")
                    
            except Exception as e:
                print(f"   ❌ Ошибка при сохранении: {e}")
        else:
            skipped_no_keywords += 1
    # =====================================================================
    # Итоговый отчет
    # =====================================================================
    print("\n" + "="*60)
    print("📊 ИТОГОВЫЙ ОТЧЕТ:")
    print(f"   ✅ Добавлено в базу на утверждение: {added_count}")
    print(f"   ⏭️ Пропущено (старше {DAYS_TO_PARSE} дней): {skipped_old}")
    print(f"   ⏭️ Пропущено (уже есть в базе): {skipped_duplicate}")
    print(f"   ⏭️ Пропущено (нет ключевых слов): {skipped_no_keywords}")
    print("="*60)


# =============================================================================
# ТОЧКА ВХОДА: Запуск скрипта
# =============================================================================
if __name__ == "__main__":
    print("🤖 ЗАПУСК AI-АГЕНТА: ПАРСЕР НОВОСТЕЙ ТГТУ")
    scrape_tstu_news()
    print("✅ Работа агента завершена.")