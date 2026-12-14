const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// เชื่อมต่อ Supabase หากมีค่า SUPABASE_URL และ SUPABASE_KEY ใน .env
const hasSupabase = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_KEY);
const supabase = hasSupabase
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
  : null;

// ข้อมูลอาหารเริ่มต้นสำหรับทดสอบทันที (และใช้เป็นฐานข้อมูลสำรองหากยังไม่เชื่อม Supabase)
let localFoods = [
  { id: 1, name: 'อกไก่ย่างพริกไทยดำ', protein: 31, sugar: 0, carbs: 0, fat: 3.6, calories: 165 },
  { id: 2, name: 'ข้าวผัดกะเพราหมูสับไข่ดาว', protein: 22, sugar: 6, carbs: 58, fat: 24, calories: 540 },
  { id: 3, name: 'สลัดแซลมอนอะโวคาโด', protein: 25, sugar: 3, carbs: 10, fat: 22, calories: 340 },
  { id: 4, name: 'ชานมไข่มุกหวาน 100%', protein: 2, sugar: 42, carbs: 65, fat: 11, calories: 370 },
  { id: 5, name: 'ไข่ต้ม 2 ฟอง + ข้าวไรซ์เบอร์รี่', protein: 15, sugar: 1, carbs: 35, fat: 10, calories: 290 },
  { id: 6, name: 'โยเกิร์ตกรีกธรรมชาติไม่เติมน้ำตาล', protein: 17, sugar: 4, carbs: 6, fat: 0.4, calories: 100 },
  { id: 7, name: 'ปลากะพงนึ่งมะนาว + ผักลวก', protein: 28, sugar: 2, carbs: 8, fat: 6, calories: 202 },
  { id: 8, name: 'ก๋วยเตี๋ยวเส้นเล็กน้ำตก (ไม่ปรุงเพิ่ม)', protein: 19, sugar: 8, carbs: 46, fat: 14, calories: 386 }
];

// จัดหมวดหมู่ 4 สารอาหารหลักตามเกณฑ์ต่อหนึ่งหน่วยบริโภค
function classifyMacros(food) {
  const protein = Number(food.protein) || 0;
  const sugar = Number(food.sugar) || 0;
  const carbs = Number(food.carbs) || 0;
  const fat = Number(food.fat) || 0;
  const tags = [];

  if (protein >= 20) tags.push('โปรตีนสูง');
  if (sugar <= 5) tags.push('น้ำตาลต่ำ');
  else if (sugar >= 15) tags.push('น้ำตาลสูง (ควรระวัง)');

  if (carbs <= 15) tags.push('คาร์บต่ำ / สายคีโต');
  if (fat <= 5) tags.push('ไขมันต่ำ');
  else if (fat >= 20) tags.push('ไขมันสูง');

  if (tags.length === 0) tags.push('สมดุล (Balanced)');
  return tags;
}

// คำนวณพลังงานแคลอรีจากโปรตีน (4), คาร์โบไฮเดรต (4), ไขมัน (9)
function calcCalories(protein, carbs, fat) {
  return Math.round(
    (Number(protein) || 0) * 4 + (Number(carbs) || 0) * 4 + (Number(fat) || 0) * 9
  );
}

// ดึงรายการอาหารทั้งหมดจาก Supabase หรือข้อมูลสำรอง
async function getAllFoods() {
  if (hasSupabase) {
    const { data, error } = await supabase
      .from('foods')
      .select('*')
      .order('id', { ascending: true });
    if (!error && Array.isArray(data)) return data;
  }
  return localFoods;
}

// API: ตรวจสอบสถานะระบบและฐานข้อมูล
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    databaseMode: hasSupabase ? 'supabase-postgresql' : 'local-memory-fallback',
    timestamp: new Date().toISOString()
  });
});

// API: ดึงและกรองเมนูตามเป้าหมายสารอาหารและคำค้นหา
app.get('/api/foods', async (req, res) => {
  try {
    const { goal = 'all', q = '' } = req.query;
    const searchText = String(q).trim().toLowerCase();
    let list = await getAllFoods();

    if (searchText) {
      list = list.filter((item) => String(item.name).toLowerCase().includes(searchText));
    }
    if (goal === 'high-protein') list = list.filter((f) => Number(f.protein) >= 20);
    if (goal === 'low-sugar') list = list.filter((f) => Number(f.sugar) <= 5);
    if (goal === 'low-carb') list = list.filter((f) => Number(f.carbs) <= 15);
    if (goal === 'low-fat') list = list.filter((f) => Number(f.fat) <= 5);

    const enriched = list.map((item) => ({
      ...item,
      calories: item.calories ?? calcCalories(item.protein, item.carbs, item.fat),
      tags: classifyMacros(item)
    }));

    res.json({ source: hasSupabase ? 'supabase' : 'local', items: enriched });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลอาหารได้', detail: err.message });
  }
});

// API: วิเคราะห์สารอาหารของเมนูที่ผู้ใช้กรอกเอง
app.post('/api/analyze', (req, res) => {
  const { name, protein, sugar, carbs, fat } = req.body || {};
  const cleanFood = {
    name: String(name || 'เมนูของคุณ').trim() || 'เมนูของคุณ',
    protein: Math.max(0, Number(protein) || 0),
    sugar: Math.max(0, Number(sugar) || 0),
    carbs: Math.max(0, Number(carbs) || 0),
    fat: Math.max(0, Number(fat) || 0)
  };
  const calories = calcCalories(cleanFood.protein, cleanFood.carbs, cleanFood.fat);
  const tags = classifyMacros(cleanFood);

  res.json({ ...cleanFood, calories, tags });
});

// API: เพิ่มเมนูใหม่ลงฐานข้อมูล (Supabase หรือหน่วยความจำชั่วคราว)
app.post('/api/foods', async (req, res) => {
  try {
    const { name, protein, sugar, carbs, fat } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อเมนูอาหาร' });
    }

    const newItem = {
      name: String(name).trim(),
      protein: Math.max(0, Number(protein) || 0),
      sugar: Math.max(0, Number(sugar) || 0),
      carbs: Math.max(0, Number(carbs) || 0),
      fat: Math.max(0, Number(fat) || 0)
    };
    newItem.calories = calcCalories(newItem.protein, newItem.carbs, newItem.fat);

    if (hasSupabase) {
      const { data, error } = await supabase
        .from('foods')
        .insert([newItem])
        .select()
        .single();
      if (error) {
        return res.status(500).json({ error: 'บันทึกข้อมูลลง Supabase ไม่สำเร็จ', detail: error.message });
      }
      return res.status(201).json({ ...data, tags: classifyMacros(data) });
    }

    const created = { id: Date.now(), ...newItem };
    localFoods = [created, ...localFoods];
    res.status(201).json({ ...created, tags: classifyMacros(created) });
  } catch (err) {
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเพิ่มเมนู', detail: err.message });
  }
});

// API: ลบเมนูตาม id (ทั้งใน Supabase และโหมดสำรองในเครื่อง)
app.delete('/api/foods/:id', async (req, res) => {
  try {
    const rawId = req.params.id;
    const numericId = Number(rawId);

    if (hasSupabase) {
      const targetId = Number.isFinite(numericId) ? numericId : rawId;
      const { data, error } = await supabase
        .from('foods')
        .delete()
        .eq('id', targetId)
        .select();

      if (error) {
        return res.status(500).json({ error: 'ลบข้อมูลบน Supabase ไม่สำเร็จ', detail: error.message });
      }
      if (!data || data.length === 0) {
        return res.status(404).json({ error: 'ไม่พบเมนูที่ต้องการลบ' });
      }
      return res.json({ deleted: true, id: targetId });
    }

    const beforeLength = localFoods.length;
    localFoods = localFoods.filter((item) => String(item.id) !== String(rawId));

    if (localFoods.length === beforeLength) {
      return res.status(404).json({ error: 'ไม่พบเมนูที่ต้องการลบ' });
    }

    res.json({ deleted: true, id: rawId });
  } catch (err) {
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการลบเมนู', detail: err.message });
  }
});

// API: ข้อเสนอแคมเปญการตลาดดิจิทัล
app.get('/api/campaign', (req, res) => {
  res.json({
    campaignName: 'กินเป็น เห็นผลไว — 4 วินาทีรู้ทัน โปรตีน น้ำตาล คาร์บ ไขมัน',
    channels: [
      {
        channel: 'TikTok / Reels',
        hook: 'เทียบเมนูยอดนิยมกับเมนูสุขภาพผ่านเว็บแอปใน 15 วินาที',
        cta: 'เช็กมื้อเที่ยงฟรีที่ลิงก์หน้าโปรไฟล์'
      },
      {
        channel: 'Facebook / IG Ads',
        hook: 'สไลด์ 4 การ์ด 4 สารอาหารหลัก: โปรตีนสูง • น้ำตาลต่ำ • คาร์บต่ำ • ไขมันต่ำ',
        cta: 'กดทดลองคัดแยกสารอาหารของมื้อนี้'
      },
      {
        channel: 'LINE OA',
        hook: 'ปุ่มริชเมนู "สแกนสารอาหารมื้อนี้" แจ้งเตือนเช็กมื้ออาหารทุกวัน',
        cta: 'พิมพ์ชื่อเมนูหรือกดปุ่มคัดแยกเป้าหมาย'
      }
    ]
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(
    `NutriSort AI running on http://localhost:${PORT} (${hasSupabase ? 'Supabase' : 'Local Mode'})`
  );
});