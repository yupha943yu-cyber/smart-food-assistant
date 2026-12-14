let currentGoal = 'all';

function readFormValues() {
  return {
    name: document.getElementById('foodName').value.trim(),
    protein: Number(document.getElementById('protein').value) || 0,
    sugar: Number(document.getElementById('sugar').value) || 0,
    carbs: Number(document.getElementById('carbs').value) || 0,
    fat: Number(document.getElementById('fat').value) || 0
  };
}

function fillSampleMeal() {
  document.getElementById('foodName').value = 'สเต็กอกไก่ + มันหวานอบ';
  document.getElementById('protein').value = 34;
  document.getElementById('sugar').value = 4;
  document.getElementById('carbs').value = 26;
  document.getElementById('fat').value = 6;
  analyzeCustom();
}

function updateGoalButtons() {
  document.querySelectorAll('.goal-btn').forEach((btn) => {
    const isActive = btn.dataset.goal === currentGoal;
    btn.classList.toggle('ring-2', isActive);
    btn.classList.toggle('ring-offset-1', isActive);
    btn.classList.toggle('ring-emerald-700', isActive);
  });
}

async function setGoal(goal) {
  currentGoal = goal;
  updateGoalButtons();
  await loadFoods();
}

async function handleSearch() {
  await loadFoods();
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    const badge = document.getElementById('dbBadge');
    badge.textContent =
      data.databaseMode === 'supabase-postgresql'
        ? '🟢 เชื่อมต่อฐานข้อมูล Supabase แล้ว'
        : '🟡 โหมดทดสอบในเครื่อง (พร้อมเชื่อม Supabase)';
  } catch {
    document.getElementById('dbBadge').textContent = '🔴 เซิร์ฟเวอร์ยังไม่ตอบสนอง';
  }
}

async function loadFoods() {
  const q = encodeURIComponent(document.getElementById('searchInput').value.trim());
  const res = await fetch(`/api/foods?goal=${currentGoal}&q=${q}`);
  const data = await res.json();
  const container = document.getElementById('foodList');
  const items = data.items || [];

  if (!items.length) {
    container.innerHTML =
      '<div class="col-span-full bg-white p-6 rounded-xl border border-slate-200 text-center text-slate-500">ไม่พบเมนูที่ตรงกับเงื่อนไขที่เลือก</div>';
    return;
  }

  container.innerHTML = items
    .map(
      (f) => `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-start gap-2 mb-2">
          <h3 class="font-bold text-base md:text-lg text-slate-900">${f.name}</h3>
          <span class="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md shrink-0">${f.calories} kcal</span>
        </div>
        <div class="grid grid-cols-4 gap-2 text-center my-3 text-xs sm:text-sm">
          <div class="bg-blue-50 p-2 rounded-lg"><div class="text-slate-500">โปรตีน</div><div class="font-bold text-blue-700">${f.protein}g</div></div>
          <div class="bg-rose-50 p-2 rounded-lg"><div class="text-slate-500">น้ำตาล</div><div class="font-bold text-rose-700">${f.sugar}g</div></div>
          <div class="bg-amber-50 p-2 rounded-lg"><div class="text-slate-500">คาร์บ</div><div class="font-bold text-amber-700">${f.carbs}g</div></div>
          <div class="bg-purple-50 p-2 rounded-lg"><div class="text-slate-500">ไขมัน</div><div class="font-bold text-purple-700">${f.fat}g</div></div>
        </div>
        <div class="flex flex-wrap gap-1.5 mt-2">
          ${(f.tags || [])
            .map((t) => `<span class="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-medium">${t}</span>`)
            .join('')}
        </div>
      </div>
    `
    )
    .join('');
}

async function analyzeCustom() {
  const payload = readFormValues();
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  const box = document.getElementById('customResult');
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="font-bold text-base md:text-lg text-emerald-950">
      ${data.name} — พลังงานโดยประมาณ ${data.calories} กิโลแคลอรี
    </div>
    <p class="text-xs text-slate-600 mt-1">
      โปรตีน ${data.protein}g • น้ำตาล ${data.sugar}g • คาร์โบไฮเดรต ${data.carbs}g • ไขมัน ${data.fat}g
    </p>
    <div class="mt-2.5 flex flex-wrap gap-2">
      ${data.tags
        .map((t) => `<span class="bg-white border border-emerald-300 text-emerald-800 text-xs px-3 py-1 rounded-full font-semibold">${t}</span>`)
        .join('')}
    </div>
  `;
}

async function saveNewFood() {
  const payload = readFormValues();
  if (!payload.name) {
    alert('กรุณากรอกชื่อเมนูอาหารก่อนบันทึกครับ');
    return;
  }
  const res = await fetch('/api/foods', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || 'บันทึกไม่สำเร็จ');
    return;
  }
  await loadFoods();
  alert(`บันทึกเมนู "${data.name}" เรียบร้อยแล้วครับ`);
}

async function loadCampaign() {
  const res = await fetch('/api/campaign');
  const data = await res.json();
  const box = document.getElementById('campaignBox');
  box.innerHTML = (data.channels || [])
    .map(
      (c) => `
      <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
        <div class="font-bold text-emerald-700 text-sm mb-1">${c.channel}</div>
        <p class="text-xs text-slate-700 mb-2">${c.hook}</p>
        <div class="text-xs font-semibold text-slate-900">CTA: ${c.cta}</div>
      </div>
    `
    )
    .join('');
}

checkHealth();
updateGoalButtons();
loadFoods();
loadCampaign();