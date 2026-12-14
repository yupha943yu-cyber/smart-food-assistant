const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

const hasSupabase = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_KEY);
const supabase = hasSupabase
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
  : null;

const SEED_FOODS = [
  {
    id: 1,
    name: 'อกไก่ย่างพริกไทยดำ',
    mealType: 'มื้อกลางวัน / หลังออกกำลังกาย',
    protein: 31,
    sugar: 0.5,
    carbs: 1.5,
    fat: 3.6
  },
  {
    id: 2,
    name: 'ข้าวผัดกะเพราหมูสับไข่ดาว',
    mealType: 'มื้อกลางวัน',
    protein: 22,
    sugar: 6,
    carbs: 58,
    fat: 24
  },
  {
    id: 3,
    name: 'สลัดแซลมอนอะโวคาโด',
    mealType: 'มื้อเย็น / คุมน้ำหนัก',
    protein: 25,
    sugar: 3,
    carbs: 10,
    fat: 22
  },
  {
    id: 4,
    name: 'ชานมไข่มุกหวาน 100%',
    mealType: 'ของหวาน / เครื่องดื่ม',
    protein: 2,
    sugar: 42,
    carbs: 65,
    fat: 11
  },
  {
    id: 5,
    name: 'ไข่ต้ม 2 ฟอง + ข้าวไรซ์เบอร์รี่',
    mealType: 'มื้อเช้า',
    protein: 15,
    sugar: 1,
    carbs: 35,
    fat: 10
  },
  {
    id: 6,
    name: 'โยเกิร์ตกรีกธรรมชาติไม่เติมน้ำตาล',
    mealType: 'ของว่าง',
    protein: 17,
    sugar: 4,
    carbs: 6,
    fat: 0.4
  },
  {
    id: 7,
    name: 'ปลากะพงนึ่งมะนาว + ผักลวก',
    mealType: 'มื้อเย็น',
    protein: 28,
    sugar: 2,
    carbs: 8,
    fat: 6
  },
  {
    id: 8,
    name: 'ก๋วยเตี๋ยวเส้นเล็กน้ำตก (ไม่ปรุงเพิ่ม)',
    mealType: 'มื้อกลางวัน',
    protein: 19,
    sugar: 8,
    carbs: 46,
    fat: 14
  },
  {
    id: 9,
    name: 'อกไก่นึ่งซีอิ๊ว + บรอกโคลี',
    mealType: 'มื้อเย็น / คุมแป้ง',
    protein: 33,
    sugar: 1.5,
    carbs: 7,
    fat: 3.2
  },
  {
    id: 10,
    name: 'ข้าวหน้าเป็ดย่าง (ไม่เอาหนัง)',
    mealType: 'มื้อกลางวัน',
    protein: 24,
    sugar: 9,
    carbs: 54,
    fat: 13
  }
];

let localFoods = SEED_FOODS.map((item) => ({ ...item }));

function round1(num) {
  return Math.round((Number(num) || 0) * 10) / 10;
}

function calcCalories(protein, carbs, fat) {
  const p = Math.max(0, Number(protein) || 0);
  const c = Math.max(0, Number(carbs) || 0);
  const f = Math.max(0, Number(fat) || 0);
  return Math.round(p * 4 + c * 4 + f * 9);
}

function calcMacroBreakdown(protein, carbs, fat) {
  const pCal = (Math.max(0, Number(protein) || 0)) * 4;
  const cCal = (Math.max(0, Number(carbs) || 0)) * 4;
  const fCal = (Math.max(0, Number(fat) || 0)) * 9;
  const total = pCal + cCal + fCal;

  if (total <= 0) {
    return { proteinPct: 0, carbsPct: 0, fatPct: 0 };
  }
  return {
    proteinPct: Math.round((pCal / total) * 100),
    carbsPct: Math.round((cCal / total) * 100),
    fatPct: Math.round((fCal / total) * 100)
  };
}

function classifyMacros(food) {
  const protein = Number(food.protein) || 0;
  const sugar = Number(food.sugar) || 0;
  const carbs = Number(food.carbs) || 0;
  const fat = Number(food.fat) || 0;
  const tags = [];

  if (protein >= 20) tags.push('โปรตีนสูง');
  else if (protein >= 12) tags.push('โปรตีนปานกลาง');

  if (sugar <= 5) tags.push('น้ำตาลต่ำ');
  else if (sugar >= 15) tags.push('น้ำตาลสูง (ควรระวัง)');

  if (carbs <= 15) tags.push('คาร์บต่ำ / สายคีโต');
  else if (carbs >= 55) tags.push('คาร์บสูง');

  if (fat <= 5) tags.push('ไขมันต่ำ');
  else if (fat >= 20) tags.push('ไขมันสูง');

  if (tags.length === 0) tags.push('สมดุล (Balanced)');
  return tags;
}

function evaluateHealthScore(food) {
  const protein = Number(food.protein) || 0;
  const sugar = Number(food.sugar) || 0;
  const carbs = Number(food.carbs) || 0;
  const fat = Number(food.fat) || 0;

  let score = 60;
  if (protein >= 25) score += 20;
  else if (protein >= 15) score += 12;

  if (sugar <= 5) score += 15;
  else if (sugar >= 25) score -= 25;
  else if (sugar >= 15) score -= 12;

  if (carbs <= 15) score += 10;
  else if (carbs >= 60) score -= 12;

  if (fat <= 6) score += 10;
  else if (fat >= 22) score -= 15;

  score = Math.max(0, Math.min(100, score));

  let grade = 'B';
  let advice = 'เหมาะสำหรับมื้อทั่วไป ควรจับคู่ผักหรือปรับสัดส่วนให้ตรงเป้าหมาย';
  if (score >= 85) {
    grade = 'A+';
    advice = 'โดดเด่นมาก เหมาะทั้งสายคุมน้ำหนัก สร้างกล้ามเนื้อ และลดน้ำตาล';
  } else if (score >= 70) {
    grade = 'A';
    advice = 'คุณภาพสารอาหารดี ใช้งานได้สะดวกในชีวิตประจำวัน';
  } else if (score < 45) {
    grade = 'C';
    advice = 'พลังงานหรือน้ำตาล/ไขมันค่อนข้างสูง ควรจำกัดความถี่หรือลดปริมาณ';
  }

  return { score, grade, advice };
}

function enrichFood(item) {
  const protein = round1(item.protein);
  const sugar = round1(item.sugar);
  const carbs = round1(item.carbs);
  const fat = round1(item.fat);
  const calories = calcCalories(protein, carbs, fat);
  const macroPct = calcMacroBreakdown(protein, carbs, fat);
  const tags = classifyMacros({ protein, sugar, carbs, fat });
  const evaluation = evaluateHealthScore({ protein, sugar, carbs, fat });

  return {
    ...item,
    mealType: item.mealType || 'มื้อทั่วไป',
    protein,
    sugar,
    carbs,
    fat,
    calories,
    macroPct,
    tags,
    evaluation
  };
}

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

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    databaseMode: hasSupabase ? 'supabase-postgresql' : 'local-memory-fallback',
    totalSeedCount: SEED_FOODS.length,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/foods', async (req, res) => {
  try {
    const { goal = 'all', q = '', sort = 'default' } = req.query;
    const searchText = String(q).trim().toLowerCase();
    let list = await getAllFoods();

    if (searchText) {
      list = list.filter(
        (item) =>
          String(item.name || '').toLowerCase().includes(searchText) ||
          String(item.mealType || '').toLowerCase().includes(searchText)
      );
    }

    if (goal === 'high-protein') list = list.filter((f) => Number(f.protein) >= 20);
    if (goal === 'low-sugar') list = list.filter((f) => Number(f.sugar) <= 5);
    if (goal === 'low-carb') list = list.filter((f) => Number(f.carbs) <= 15);
    if (goal === 'low-fat') list = list.filter((f) => Number(f.fat) <= 5);

    let enriched = list.map(enrichFood);

    if (sort === 'protein-desc') enriched.sort((a, b) => b.protein - a.protein);
    else if (sort === 'sugar-asc') enriched.sort((a, b) => a.sugar - b.sugar);
    else if (sort === 'carbs-asc') enriched.sort((a, b) => a.carbs - b.carbs);
    else if (sort === 'fat-asc') enriched.sort((a, b) => a.fat - b.fat);
    else if (sort === 'calories-asc') enriched.sort((a, b) => a.calories - b.calories);
    else if (sort === 'score-desc') enriched.sort((a, b) => b.evaluation.score - a.evaluation.score);

    res.json({
      source: hasSupabase ? 'supabase' : 'local',
      count: enriched.length,
      items: enriched
    });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลอาหารได้', detail: err.message });
  }
});

app.post('/api/analyze', (req, res) => {
  const { name, mealType, protein, sugar, carbs, fat } = req.body || {};
  const base = {
    name: String(name || 'เมนูที่กำลังวิเคราะห์').trim() || 'เมนูที่กำลังวิเคราะห์',
    mealType: String(mealType || 'มื้อทั่วไป').trim() || 'มื้อทั่วไป',
    protein: Math.max(0, Number(protein) || 0),
    sugar: Math.max(0, Number(sugar) || 0),
    carbs: Math.max(0, Number(carbs) || 0),
    fat: Math.max(0, Number(fat) || 0)
  };
  res.json(enrichFood(base));
});

app.post('/api/foods', async (req, res) => {
  try {
    const { name, mealType, protein, sugar, carbs, fat } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อเมนูอาหารก่อนบันทึก' });
    }

    const newItem = {
      name: String(name).trim(),
      mealType: String(mealType || 'มื้อทั่วไป').trim() || 'มื้อทั่วไป',
      protein: Math.max(0, round1(protein)),
      sugar: Math.max(0, round1(sugar)),
      carbs: Math.max(0, round1(carbs)),
      fat: Math.max(0, round1(fat))
    };

    if (hasSupabase) {
      const { data, error } = await supabase
        .from('foods')
        .insert([newItem])
        .select()
        .single();
      if (error) {
        return res.status(500).json({ error: 'บันทึกข้อมูลลง Supabase ไม่สำเร็จ', detail: error.message });
      }
      return res.status(201).json(enrichFood(data));
    }

    const created = { id: Date.now(), ...newItem };
    localFoods = [created, ...localFoods];
    res.status(201).json(enrichFood(created));
  } catch (err) {
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเพิ่มเมนู', detail: err.message });
  }
});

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

app.post('/api/foods/reset-seed', async (req, res) => {
  try {
    if (!hasSupabase) {
      localFoods = SEED_FOODS.map((item) => ({ ...item }));
      return res.json({
        reset: true,
        source: 'local',
        count: localFoods.length,
        items: localFoods.map(enrichFood)
      });
    }

    return res.status(400).json({
      error: 'โหมด Supabase เปิดใช้งานอยู่ แนะนำให้จัดการข้อมูลผ่านตาราง foods บน Supabase โดยตรง'
    });
  } catch (err) {
    res.status(500).json({ error: 'ไม่สามารถรีเซ็ตข้อมูลตัวอย่างได้', detail: err.message });
  }
});

app.get('/api/campaign', (req, res) => {
  res.json({
    campaignName: 'กินเป็น เห็นผลไว — 4 วินาทีรู้ทัน โปรตีน น้ำตาล คาร์บ ไขมัน',
    channels: [
      {
        channel: 'TikTok / Reels',
        hook: 'เทียบเมนูยอดนิยมกับเมนูสุขภาพผ่านเว็บแอปใน 15 วินาที พร้อมดูเกรดสารอาหารทันที',
        cta: 'เช็กมื้อเที่ยงฟรีที่ลิงก์หน้าโปรไฟล์'
      },
      {
        channel: 'Facebook / IG Ads',
        hook: 'สไลด์ 4 การ์ด 4 สารอาหารหลัก: โปรตีนสูง • น้ำตาลต่ำ • คาร์บต่ำ • ไขมันต่ำ',
        cta: 'กดเข้าหน้าเพิ่มเมนูแล้วทดลองคำนวณมื้อนี้'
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