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
        # ШАГ 3: Проверка ключевых слов
        # =====================================================================
        matches = find_keywords(title)
        full_text = ""
        
        # Если в заголовке ключевых слов нет, нужно загрузить полную страницу новости
        if not matches:
            try:
                full_response = requests.get(href, headers=headers, timeout=15)
                full_response.raise_for_status()
                full_soup = BeautifulSoup(full_response.text, 'html.parser')
                
                # Извлекаем дату из полной страницы, если не нашли её в превью
                if not news_date:
                    news_date = parse_date_from_time_tag(full_soup)
                    if news_date and news_date < CUTOFF_DATE:
                        skipped_old += 1
                        continue
                
                # Ищем основной текст новости. В WordPress это обычно классы 'entry-content' или 'wp-block-post-content'
                content_div = full_soup.find(class_=re.compile('entry-content|wp-block-post-content'))
                if content_div:
                    full_text = content_div.get_text(separator=' ', strip=True)
                else:
                    full_text = full_soup.get_text(separator=' ', strip=True) # Фоллбэк на весь текст страницы
                
                matches = find_keywords(full_text)
            except requests.RequestException as e:
                print(f"   ⚠️ Не удалось загрузить полную новость {href}: {e}")
                continue
        
        if not matches:
            skipped_no_keywords += 1
            continue
        
        # =====================================================================
        # ШАГ 4: Все проверки пройдены! Сохраняем в базу данных Supabase
        # =====================================================================
        print(f"✅ Найдена подходящая новость: {title[:60]}...")
        print(f"   Дата: {news_date.strftime('%Y-%m-%d') if news_date else 'неизвестно'}")
        print(f"   Ключевые слова: {', '.join(matches)}")
        
        try:
            supabase.table('news_queue').insert({
                'source': 'tstu',
                'original_url': href,
                'title': title,
                'title_hash': create_title_hash(title),
                'content': full_text[:1500] if full_text else title, # Сохраняем первые 1500 символов для превью в кабинете
                'matched_keywords': ', '.join(matches),
                'status': 'pending',
                'news_date': news_date.isoformat() if news_date else None
            }).execute()
            added_count += 1
        except Exception as e:
            print(f"   ❌ Ошибка при сохранении в базу данных: {e}")
    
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