const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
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

// ข้อมูลบัญชีสำหรับเข้าสู่ระบบจัดการเมนู (ตั้งค่าใน .env ได้: ADMIN_USER, ADMIN_PASS)
const ADMIN_USER = String(process.env.ADMIN_USER || 'admin').trim();
const ADMIN_PASS = String(process.env.ADMIN_PASS || '051').trim();
const SESSION_SECRET = String(
  process.env.SESSION_SECRET ||
    crypto.createHash('sha256').update(`${ADMIN_USER}:${ADMIN_PASS}:food-health-system`).digest('hex')
);
const activeTokens = new Set();

function signToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ user: username, iat: Date.now() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') return null;
  if (!activeTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed && parsed.user ? parsed : null;
  } catch {
    return null;
  }
}

function extractTokenFromReq(req) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const customHeader = String(req.headers['x-auth-token'] || '').trim();
  return customHeader || null;
}

function requireStaffAuth(req, res, next) {
  const token = extractTokenFromReq(req);
  const session = verifyAuthToken(token);
  if (!session) {
    return res.status(401).json({
      error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการเพิ่ม แก้ไข หรือลบข้อมูลเมนู'
    });
  }
  req.user = session;
  return next();
}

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
    mealType: 'ของว่าง / เครื่องดื่ม',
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
    mealType: 'ของว่าง / เครื่องดื่ม',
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
    mealType: 'มื้อเย็น',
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

function sanitizeNonNegativeNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 10) / 10;
}

function sanitizeText(val, fallback) {
  const str = String(val ?? '').trim();
  return str.length > 0 ? str : fallback;
}

function calcCalories(protein, carbs, fat) {
  const p = sanitizeNonNegativeNumber(protein);
  const c = sanitizeNonNegativeNumber(carbs);
  const f = sanitizeNonNegativeNumber(fat);
  return Math.round(p * 4 + c * 4 + f * 9);
}

function calcMacroBreakdown(protein, carbs, fat) {
  const pCal = sanitizeNonNegativeNumber(protein) * 4;
  const cCal = sanitizeNonNegativeNumber(carbs) * 4;
  const fCal = sanitizeNonNegativeNumber(fat) * 9;
  const totalCal = pCal + cCal + fCal;

  if (totalCal <= 0) {
    return { proteinPct: 0, carbsPct: 0, fatPct: 0 };
  }

  return {
    proteinPct: Math.round((pCal / totalCal) * 100),
    carbsPct: Math.round((cCal / totalCal) * 100),
    fatPct: Math.round((fCal / totalCal) * 100)
  };
}

function classifyMacros(food) {
  const protein = sanitizeNonNegativeNumber(food.protein);
  const sugar = sanitizeNonNegativeNumber(food.sugar);
  const carbs = sanitizeNonNegativeNumber(food.carbs);
  const fat = sanitizeNonNegativeNumber(food.fat);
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
  const protein = sanitizeNonNegativeNumber(food.protein);
  const sugar = sanitizeNonNegativeNumber(food.sugar);
  const carbs = sanitizeNonNegativeNumber(food.carbs);
  const fat = sanitizeNonNegativeNumber(food.fat);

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
  const protein = sanitizeNonNegativeNumber(item.protein);
  const sugar = sanitizeNonNegativeNumber(item.sugar);
  const carbs = sanitizeNonNegativeNumber(item.carbs);
  const fat = sanitizeNonNegativeNumber(item.fat);
  const mealType = sanitizeText(item.mealType, 'มื้อทั่วไป');
  const calories = calcCalories(protein, carbs, fat);
  const macroPct = calcMacroBreakdown(protein, carbs, fat);
  const tags = classifyMacros({ protein, sugar, carbs, fat });
  const evaluation = evaluateHealthScore({ protein, sugar, carbs, fat });

  return {
    ...item,
    name: sanitizeText(item.name, 'เมนูอาหาร'),
    mealType,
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

function normalizeId(rawId) {
  const num = Number(rawId);
  return Number.isInteger(num) && String(num) === String(rawId).trim() ? num : String(rawId).trim();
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

// API: เข้าสู่ระบบผู้ดูแล/จัดการข้อมูลอาหาร
app.post('/api/auth/login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  const cleanUser = String(username).trim();
  const cleanPass = String(password).trim();

  if (!cleanUser || !cleanPass) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  }

  if (cleanUser !== ADMIN_USER || cleanPass !== ADMIN_PASS) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }

  const token = signToken(cleanUser);
  activeTokens.add(token);

  return res.json({
    authenticated: true,
    user: cleanUser,
    token
  });
});

// API: ตรวจสอบสถานะการเข้าสู่ระบบ
app.get('/api/auth/session', (req, res) => {
  const token = extractTokenFromReq(req);
  const session = verifyAuthToken(token);
  if (!session) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({ authenticated: true, user: session.user });
});

// API: ออกจากระบบ
app.post('/api/auth/logout', (req, res) => {
  const token = extractTokenFromReq(req);
  if (token) {
    activeTokens.delete(token);
  }
  return res.json({ authenticated: false });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    systemName: 'ระบบช่วยดูแลสุขภาพด้านอาหาร',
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

    if (goal === 'high-protein') list = list.filter((f) => sanitizeNonNegativeNumber(f.protein) >= 20);
    if (goal === 'low-sugar') list = list.filter((f) => sanitizeNonNegativeNumber(f.sugar) <= 5);
    if (goal === 'low-carb') list = list.filter((f) => sanitizeNonNegativeNumber(f.carbs) <= 15);
    if (goal === 'low-fat') list = list.filter((f) => sanitizeNonNegativeNumber(f.fat) <= 5);

    const enriched = list.map(enrichFood);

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
  const body = req.body || {};
  const draft = {
    name: sanitizeText(body.name, 'เมนูที่กำลังวิเคราะห์'),
    mealType: sanitizeText(body.mealType, 'มื้อทั่วไป'),
    protein: sanitizeNonNegativeNumber(body.protein),
    sugar: sanitizeNonNegativeNumber(body.sugar),
    carbs: sanitizeNonNegativeNumber(body.carbs),
    fat: sanitizeNonNegativeNumber(body.fat)
  };
  res.json(enrichFood(draft));
});

app.post('/api/foods', requireStaffAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const cleanName = String(body.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อเมนูอาหารก่อนบันทึก' });
    }

    const newItem = {
      name: cleanName,
      mealType: sanitizeText(body.mealType, 'มื้อทั่วไป'),
      protein: sanitizeNonNegativeNumber(body.protein),
      sugar: sanitizeNonNegativeNumber(body.sugar),
      carbs: sanitizeNonNegativeNumber(body.carbs),
      fat: sanitizeNonNegativeNumber(body.fat)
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
    return res.status(201).json(enrichFood(created));
  } catch (err) {
    return res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเพิ่มเมนู', detail: err.message });
  }
});

app.put('/api/foods/:id', requireStaffAuth, async (req, res) => {
  try {
    const targetId = normalizeId(req.params.id);
    const body = req.body || {};
    const cleanName = String(body.name || '').trim();

    if (!cleanName) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อเมนูอาหารก่อนบันทึกการแก้ไข' });
    }

    const updatedFields = {
      name: cleanName,
      mealType: sanitizeText(body.mealType, 'มื้อทั่วไป'),
      protein: sanitizeNonNegativeNumber(body.protein),
      sugar: sanitizeNonNegativeNumber(body.sugar),
      carbs: sanitizeNonNegativeNumber(body.carbs),
      fat: sanitizeNonNegativeNumber(body.fat)
    };

    if (hasSupabase) {
      const { data, error } = await supabase
        .from('foods')
        .update(updatedFields)
        .eq('id', targetId)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: 'แก้ไขข้อมูลบน Supabase ไม่สำเร็จ', detail: error.message });
      }
      if (!data) {
        return res.status(404).json({ error: 'ไม่พบเมนูที่ต้องการแก้ไข' });
      }
      return res.json(enrichFood(data));
    }

    const idx = localFoods.findIndex((item) => String(item.id) === String(targetId));
    if (idx === -1) {
      return res.status(404).json({ error: 'ไม่พบเมนูที่ต้องการแก้ไข' });
    }

    localFoods[idx] = { ...localFoods[idx], ...updatedFields };
    return res.json(enrichFood(localFoods[idx]));
  } catch (err) {
    return res.status(500).json({ error: 'เกิดข้อผิดพลาดในการแก้ไขเมนู', detail: err.message });
  }
});

app.delete('/api/foods/:id', requireStaffAuth, async (req, res) => {
  try {
    const targetId = normalizeId(req.params.id);

    if (hasSupabase) {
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

    const beforeLen = localFoods.length;
    localFoods = localFoods.filter((item) => String(item.id) !== String(targetId));

    if (localFoods.length === beforeLen) {
      return res.status(404).json({ error: 'ไม่พบเมนูที่ต้องการลบ' });
    }

    return res.json({ deleted: true, id: targetId });
  } catch (err) {
    return res.status(500).json({ error: 'เกิดข้อผิดพลาดในการลบเมนู', detail: err.message });
  }
});

app.post('/api/foods/reset-seed', requireStaffAuth, async (req, res) => {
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
      error: 'โหมด Supabase เปิดใช้งานอยู่ กรุณาจัดการข้อมูลผ่านตาราง foods บน Supabase โดยตรง'
    });
  } catch (err) {
    return res.status(500).json({ error: 'ไม่สามารถรีเซ็ตข้อมูลตัวอย่างได้', detail: err.message });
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
        cta: 'กดเข้าหน้าจัดการข้อมูลเพื่อทดลองคำนวณมื้อนี้'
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
    `ระบบช่วยดูแลสุขภาพด้านอาหาร running on http://localhost:${PORT} (${hasSupabase ? 'Supabase' : 'Local Mode'})`
  );
});