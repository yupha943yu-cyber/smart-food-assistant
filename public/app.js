let currentGoal = 'all';
let pendingDelete = null;
let toastTimer = null;

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden', 'border-slate-700', 'border-rose-500', 'border-emerald-500');
  toast.classList.add(type === 'error' ? 'border-rose-500' : 'border-emerald-500');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function readFormValues() {
  return {
    name: document.getElementById('foodName').value.trim(),
    protein: Number(document.getElementById('protein').value) || 0,
    sugar: Number(document.getElementById('sugar').value) || 0,
    carbs: Number(document.getElementById('carbs').value) || 0,
    fat: Number(document.getElementById('fat').value) || 0
  };
}

function clearForm() {
  document.getElementById('foodName').value = '';
  document.getElementById('protein').value = '';
  document.getElementById('sugar').value = '';
  document.getElementById('carbs').value = '';
  document.getElementById('fat').value = '';
  document.getElementById('customResult').classList.add('hidden');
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
    btn.classList.toggle('ring-offset-2', isActive);
    btn.classList.toggle('ring-emerald-600', isActive);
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
  const badge = document.getElementById('dbBadge');
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    badge.textContent =
      data.databaseMode === 'supabase-postgresql'
        ? '🟢 เชื่อมต่อฐานข้อมูล Supabase แล้ว'
        : '🟡 โหมดทดสอบในเครื่อง (พร้อมเชื่อม Supabase)';
  } catch {
    badge.textContent = '🔴 เซิร์ฟเวอร์ยังไม่ตอบสนอง';
  }
}

async function loadFoods() {
  const q = encodeURIComponent(document.getElementById('searchInput').value.trim());
  const res = await fetch(`/api/foods?goal=${currentGoal}&q=${q}`);
  const data = await res.json();
  const container = document.getElementById('foodList');
  const countBadge = document.getElementById('resultCount');
  const items = data.items || [];

  countBadge.textContent = `${items.length} เมนู`;

  if (!items.length) {
    container.innerHTML = `
      <div class="col-span-full bg-white p-8 rounded-2xl border border-dashed border-slate-300 text-center">
        <p class="text-slate-600 font-medium">ไม่พบเมนูที่ตรงกับเงื่อนไขหรือคำค้นหาที่เลือก</p>
        <button
          type="button"
          onclick="resetFilters()"
          class="mt-3 text-xs font-semibold text-emerald-700 hover:underline"
        >
          ล้างตัวกรองเพื่อดูเมนูทั้งหมด
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = items
    .map((f) => {
      const safeName = escapeHtml(f.name);
      const jsName = encodeURIComponent(String(f.name ?? ''));
      return `
        <article class="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/90 hover:border-emerald-300 transition flex flex-col justify-between">
          <div>
            <div class="flex items-start justify-between gap-3 mb-3">
              <h3 class="font-bold text-base sm:text-lg text-slate-900 leading-snug">${safeName}</h3>
              <div class="flex items-center gap-2 shrink-0">
                <span class="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
                  ${f.calories} kcal
                </span>
                <button
                  type="button"
                  onclick="openDeleteModal('${encodeURIComponent(String(f.id))}', '${jsName}')"
                  title="ลบเมนูนี้"
                  class="text-xs font-semibold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 px-2.5 py-1 rounded-lg transition"
                >
                  ลบ
                </button>
              </div>
            </div>

            <div class="grid grid-cols-4 gap-2 text-center my-3 text-xs sm:text-sm">
              <div class="bg-blue-50/90 border border-blue-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-blue-600 font-medium">โปรตีน</div>
                <div class="font-extrabold text-blue-800 mt-0.5">${f.protein}g</div>
              </div>
              <div class="bg-rose-50/90 border border-rose-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-rose-600 font-medium">น้ำตาล</div>
                <div class="font-extrabold text-rose-800 mt-0.5">${f.sugar}g</div>
              </div>
              <div class="bg-amber-50/90 border border-amber-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-amber-700 font-medium">คาร์บ</div>
                <div class="font-extrabold text-amber-900 mt-0.5">${f.carbs}g</div>
              </div>
              <div class="bg-purple-50/90 border border-purple-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-purple-600 font-medium">ไขมัน</div>
                <div class="font-extrabold text-purple-800 mt-0.5">${f.fat}g</div>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
            ${(f.tags || [])
              .map(
                (t) =>
                  `<span class="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200/80 px-2.5 py-0.5 rounded-full font-semibold">${escapeHtml(t)}</span>`
              )
              .join('')}
          </div>
        </article>
      `;
    })
    .join('');
}

async function resetFilters() {
  document.getElementById('searchInput').value = '';
  currentGoal = 'all';
  updateGoalButtons();
  await loadFoods();
}

function openDeleteModal(encodedId, encodedName) {
  const id = decodeURIComponent(encodedId);
  const name = decodeURIComponent(encodedName);
  pendingDelete = { id, name };
  document.getElementById('deleteTargetName').textContent = `"${name}"`;
  const modal = document.getElementById('deleteModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeDeleteModal() {
  pendingDelete = null;
  const modal = document.getElementById('deleteModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function confirmDeleteFood() {
  if (!pendingDelete) return;
  const { id, name } = pendingDelete;
  const btn = document.getElementById('confirmDeleteBtn');
  btn.disabled = true;
  btn.textContent = 'กำลังลบ...';

  try {
    const res = await fetch(`/api/foods/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || 'ลบเมนูไม่สำเร็จ', 'error');
      return;
    }

    closeDeleteModal();
    await loadFoods();
    showToast(`ลบเมนู "${name}" เรียบร้อยแล้ว`);
  } catch {
    showToast('เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อลบเมนู', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'ลบเมนูนี้';
  }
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
    <div class="font-bold text-base sm:text-lg text-emerald-950">
      ${escapeHtml(data.name)} — พลังงานโดยประมาณ ${data.calories} กิโลแคลอรี
    </div>
    <p class="text-xs text-slate-600 mt-1">
      โปรตีน ${data.protein}g • น้ำตาล ${data.sugar}g • คาร์โบไฮเดรต ${data.carbs}g • ไขมัน ${data.fat}g
    </p>
    <div class="mt-2.5 flex flex-wrap gap-2">
      ${(data.tags || [])
        .map(
          (t) =>
            `<span class="bg-white border border-emerald-300 text-emerald-800 text-xs px-3 py-1 rounded-full font-semibold">${escapeHtml(t)}</span>`
        )
        .join('')}
    </div>
  `;
  showToast(`วิเคราะห์ "${data.name}" เสร็จแล้ว`);
}

async function saveNewFood() {
  const payload = readFormValues();
  if (!payload.name) {
    showToast('กรุณากรอกชื่อเมนูอาหารก่อนบันทึกครับ', 'error');
    document.getElementById('foodName').focus();
    return;
  }

  const res = await fetch('/api/foods', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();

  if (!res.ok) {
    showToast(data.error || 'บันทึกเมนูไม่สำเร็จ', 'error');
    return;
  }

  await loadFoods();
  showToast(`บันทึกเมนู "${data.name}" เรียบร้อยแล้ว`);
}

async function loadCampaign() {
  const res = await fetch('/api/campaign');
  const data = await res.json();
  document.getElementById('campaignTitle').textContent = data.campaignName || '';
  const box = document.getElementById('campaignBox');
  box.innerHTML = (data.channels || [])
    .map(
      (c) => `
      <div class="p-4 rounded-xl bg-slate-50 border border-slate-200/90">
        <div class="font-bold text-emerald-700 text-sm mb-1">${escapeHtml(c.channel)}</div>
        <p class="text-xs text-slate-700 mb-2 leading-relaxed">${escapeHtml(c.hook)}</p>
        <div class="text-xs font-semibold text-slate-900">CTA: ${escapeHtml(c.cta)}</div>
      </div>
    `
    )
    .join('');
}

checkHealth();
updateGoalButtons();
loadFoods();
loadCampaign();