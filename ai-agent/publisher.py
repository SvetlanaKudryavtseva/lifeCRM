# =============================================================================
# AI-АГЕНТ: ПУБЛИКАТОР НОВОСТЕЙ В ГРУППУ ВКОНТАКТЕ
# =============================================================================
# Этот скрипт:
# 1. Забирает из Supabase новости со статусом 'approved' (утверждённые вами).
# 2. Для каждой новости:
#    - Скачивает картинку с сайта ТГТУ на ваш компьютер.
#    - Загружает её в ВК через API.
#    - Создаёт пост с заголовком, текстом, ссылкой и хештегами.
# 3. Обновляет статус новости на 'published', чтобы не публиковать повторно.
# =============================================================================

import os
import re
import requests
import tempfile
from supabase import create_client, Client
from dotenv import load_dotenv

# =============================================================================
# 1. НАСТРОЙКА: Загрузка секретов из .env
# =============================================================================
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
VK_TOKEN = os.getenv("VK_TOKEN")
VK_GROUP_ID = os.getenv("VK_GROUP_ID")

# Проверяем, что все нужные переменные есть
if not all([SUPABASE_URL, SUPABASE_KEY, VK_TOKEN, VK_GROUP_ID]):
    print("❌ ОШИБКА: Не все переменные заданы в .env!")
    print("   Нужны: SUPABASE_URL, SUPABASE_KEY, VK_TOKEN, VK_GROUP_ID")
    exit(1)

# Инициализация клиента Supabase
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# Версия API ВК (актуальная на 2026 год)
VK_API_VERSION = "5.199"


# =============================================================================
# 2. ФУНКЦИЯ: Вызов API ВКонтакте
# =============================================================================
def vk_api(method, **params):
    """
    Делает запрос к API ВК и возвращает ответ.
    Автоматически добавляет токен и версию API.
    """
    url = f"https://api.vk.com/method/{method}"
    params["access_token"] = VK_TOKEN
    params["v"] = VK_API_VERSION
    
    response = requests.post(url, data=params, timeout=30)
    result = response.json()
    
    # Проверяем, нет ли ошибки в ответе
    if "error" in result:
        error = result["error"]
        print(f"   ❌ Ошибка ВК [{error['error_code']}]: {error['error_msg']}")
        return None
    
    return result.get("response")


# =============================================================================
# 3. ФУНКЦИЯ: Формирование текста поста (без загрузки картинки)
# =============================================================================
def format_post_message(news):
    """
    Формирует красивый текст поста для ВК из данных новости.
    """
    title = news.get("title", "")
    content = news.get("content", "")
    original_url = news.get("original_url", "")
    keywords = news.get("matched_keywords", "")
    
    # Формируем хештеги из ключевых слов
    hashtags = ""
    if keywords:
        words = set(keywords.split(", "))
        tags = []
        for word in words:
            clean_word = re.sub(r'[^\wа-яА-ЯёЁ]', '', word)
            if clean_word and len(clean_word) > 2:
                tags.append(f"#{clean_word}")
        hashtags = "\n\n" + " ".join(tags[:5])
    
    # Собираем финальный текст
    message = f"📰 {title}\n\n{content}"
    
    if original_url:
        message += f"\n\n🔗 Подробнее: {original_url}"
    
    message += hashtags
    
    # ВК ограничивает пост до 16000 символов
    if len(message) > 15000:
        message = message[:14900] + "\n\n... (полный текст по ссылке)"
    
    return message



# =============================================================================
# 4. ФУНКЦИЯ: Формирование текста поста
# =============================================================================
def format_post_message(news):
    """
    Формирует красивый текст поста для ВК из данных новости.
    """
    title = news.get("title", "")
    content = news.get("content", "")
    original_url = news.get("original_url", "")
    keywords = news.get("matched_keywords", "")
    
    # Формируем хештеги из ключевых слов
    hashtags = ""
    if keywords:
        # Берём только уникальные слова, убираем спецсимволы
        words = set(keywords.split(", "))
        tags = []
        for word in words:
            # Хештег не должен содержать пробелов и спецсимволов
            clean_word = re.sub(r'[^\wа-яА-ЯёЁ]', '', word)
            if clean_word and len(clean_word) > 2:
                tags.append(f"#{clean_word}")
        hashtags = "\n\n" + " ".join(tags[:5])  # Максимум 5 хештегов
    
    # Собираем финальный текст
    message = f"📰 {title}\n\n{content}"
    
    if original_url:
        message += f"\n\n🔗 Подробнее: {original_url}"
    
    message += hashtags
    
    # ВК ограничивает пост до 16000 символов
    if len(message) > 15000:
        message = message[:14900] + "\n\n... (полный текст по ссылке)"
    
    return message


# =============================================================================
# 3. ФУНКЦИЯ: Формирование текста поста (без загрузки картинки)
# =============================================================================
def format_post_message(news):
    """
    Формирует красивый текст поста для ВК из данных новости.
    """
    title = news.get("title", "")
    content = news.get("content", "")
    original_url = news.get("original_url", "")
    keywords = news.get("matched_keywords", "")
    
    # Формируем хештеги из ключевых слов
    hashtags = ""
    if keywords:
        words = set(keywords.split(", "))
        tags = []
        for word in words:
            clean_word = re.sub(r'[^\wа-яА-ЯёЁ]', '', word)
            if clean_word and len(clean_word) > 2:
                tags.append(f"#{clean_word}")
        hashtags = "\n\n" + " ".join(tags[:5])
    
    # Собираем финальный текст
    message = f"📰 {title}\n\n{content}"
    
    if original_url:
        message += f"\n\n🔗 Подробнее: {original_url}"
    
    message += hashtags
    
    # ВК ограничивает пост до 16000 символов
    if len(message) > 15000:
        message = message[:14900] + "\n\n... (полный текст по ссылке)"
    
    return message


# =============================================================================
# 5. ОСНОВНАЯ ФУНКЦИЯ: Публикация новостей
# =============================================================================
def publish_approved_news():
    """
    Находит все новости со статусом 'approved' и публикует их в ВК.
    """
    print("🔍 Ищу утверждённые новости в базе...")
    
    result = supabase.table("news_queue").select("*").eq("status", "approved").execute()
    
    if not result.data:
        print("✨ Нет новостей, ожидающих публикации. Отличная работа!")
        return
    
    print(f"📬 Найдено {len(result.data)} новостей для публикации.")
    
    published_count = 0
    error_count = 0
    
    for news in result.data:
        print(f"\n{'='*60}")
        print(f"📝 Публикую: {news['title'][:60]}...")
        
        # 1. Формируем текст поста
        message = format_post_message(news)
        
        # 2. Создаём пост на стене группы (ВК автоматически создаст превью из ссылки)
        post_params = {
            "owner_id": f"-{VK_GROUP_ID}",
            "message": message,
            "from_group": 1
        }
        
        # Если есть ссылка на оригинал — добавляем её (ВК создаст превью с картинкой)
        if news.get("original_url"):
            post_params["attachments"] = news["original_url"]
        
        post_result = vk_api("wall.post", **post_params)
        
        if post_result and "post_id" in post_result:
            post_id = post_result["post_id"]
            print(f"   ✅ Пост опубликован! ID: {post_id}")
            
            # 3. Обновляем статус новости на 'published'
            supabase.table("news_queue").update({
                "status": "published",
                "vk_post_id": post_id
            }).eq("id", news["id"]).execute()
            
            published_count += 1
        else:
            print(f"   ❌ Не удалось опубликовать пост")
            error_count += 1
    
    # Итоговый отчёт
    print(f"\n{'='*60}")
    print("📊 ИТОГ ПУБЛИКАЦИИ:")
    print(f"   ✅ Успешно опубликовано: {published_count}")
    print(f"   ❌ Ошибок: {error_count}")
    print("="*60)


# =============================================================================
# ТОЧКА ВХОДА
# =============================================================================
if __name__ == "__main__":
    print("🤖 ЗАПУСК ПУБЛИКАТОРА НОВОСТЕЙ В ВК")
    publish_approved_news()
    print("✅ Работа завершена.")