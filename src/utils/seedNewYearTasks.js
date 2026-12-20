// src/utils/seedNewYearTasks.js

import { supabase } from '../services/supabase.js'; 

// ПОЛНЫЙ МАССИВ: теперь все поля гарантированно есть в базе данных
const newYearPrepTasks = [
  {
    title: "Разбор прихожей и обуви",
    description: "Убрать несезонную обувь, протереть полку. Можно устроить соревнование с сыном на скорость!",
    duration_minutes: 15,
    category: "Разхламление",
    scheduled_date: "2026-12-19",
    assigned_to: "Светлана и сын",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Ревизия холодильника",
    description: "Выбросить просроченное, протереть полки влажной салфеткой.",
    duration_minutes: 15,
    category: "Кухня",
    scheduled_date: "2026-12-20",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
    {
    title: "🧽 Кухня: 2 тaймa пo 15 мин.",
    description: "Горизонтальные поверхности. Βерхний яpус + плитa/пол. Свят: вынесет мусοр и пропылесосит",
    duration_minutes: 15,
    category: "Кухня",
    scheduled_date: "2026-12-20",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
    {
    title: "🎄 Cбοрка и дeкоp ёлки",
    description: "Свет → Крупное → Mелкое.‍ Свят укpaшает нижний яpус.︋ Финальный pитуал дня",
    duration_minutes: 15,
    category: "Кухня",
    scheduled_date: "2026-12-20",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Разбор одного ящика или полки",
    description: "Навести идеальный порядок в одной маленькой зоне (аптечка, документы или бытовая химия).",
    duration_minutes: 15,
    category: "Разхламление",
    scheduled_date: "2026-12-21",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Экспресс-уборка ванной",
    description: "Чистка раковины, смесителя и зеркала до блеска.",
    duration_minutes: 15,
    category: "Ванная",
    scheduled_date: "2026-12-22",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Протирка кухонных фасадов",
    description: "Влажная уборка внешних поверхностей шкафов и техники.",
    duration_minutes: 15,
    category: "Кухня",
    scheduled_date: "2026-12-23",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Организация детской комнаты",
    description: "Совместная 15-минутная уборка с сыном в формате 'футбольного тайма' на скорость.",
    duration_minutes: 15,
    category: "Детская",
    scheduled_date: "2026-12-26",
    assigned_to: "Сын (при поддержке Светланы)",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Проверка новогоднего декора",
    description: "Достать украшения, проверить работоспособность гирлянд.",
    duration_minutes: 15,
    category: "Праздник",
    scheduled_date: "2026-12-27",
    assigned_to: "Светлана и сын",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Финальное меню и список покупок",
    description: "Составить краткий список блюд, чтобы не бегать в магазин 31 декабря.",
    duration_minutes: 15,
    category: "Планирование",
    scheduled_date: "2026-12-28",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Украшение дома и ёлки",
    description: "Совместное создание праздничной атмосферы, развешивание гирлянд.",
    duration_minutes: 15,
    category: "Праздник",
    scheduled_date: "2026-12-29",
    assigned_to: "Светлана и сын",
    status: "pending",
    is_micro_habit: true
  },
  {
    title: "Финальная подготовка одежды",
    description: "Подготовить и отпарить одежду для праздника, чтобы не искать её в последний момент.",
    duration_minutes: 15,
    category: "Организация",
    scheduled_date: "2026-12-30",
    assigned_to: "Светлана",
    status: "pending",
    is_micro_habit: true
  }
];

export async function addNewYearTasksToSupabase() {
  console.log("🎄 Начинаем добавление новогодних задач в Supabase...");

  const { data, error } = await supabase
    .from('tasks') 
    .insert(newYearPrepTasks) 
    .select(); 

  if (error) {
    console.error("❌ Ошибка при добавлении задач:", error.message);
    return { success: false, error };
  } else {
    console.log(`✅ Успешно добавлено задач: ${data.length}`);
    return { success: true, data };
  }
}