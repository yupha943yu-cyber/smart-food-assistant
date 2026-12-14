const AUTH_STORAGE_KEY = 'food_health_auth_token';
const USER_STORAGE_KEY = 'food_health_auth_user';

let activePage = 'menu';
let currentGoal = 'all';
let currentSort = 'default';
let allFoodsCache = [];
let pendingDelete = null;
let toastTimer = null;
let authToken = localStorage.getItem(AUTH_STORAGE_KEY) || '';
let authUser = localStorage.getItem(USER_STORAGE_KEY) || '';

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

function getAuthHeaders(includeJson = true) {
  const headers = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return headers;
}

function updateAuthUI() {
  const isLoggedIn = Boolean(authToken && authUser);
  const badge = document.getElementById('authStatusBadge');
  const logoutBtn = document.getElementById('logoutBtn');
  const loginPanel = document.getElementById('loginPanel');
  const workspace = document.getElementById('managementWorkspace');

  if (isLoggedIn) {
    badge.textContent = `🟢 เข้าสู่ระบบแล้ว: ${authUser}`;
    logoutBtn.classList.remove('hidden');
    logoutBtn.classList.add('inline-flex');
    loginPanel.classList.add('hidden');
    workspace.classList.remove('hidden');
    renderManageList();
  } else {
    badge.textContent = '🔒 สถานะ: ยังไม่ได้เข้าสู่ระบบ';
    logoutBtn.classList.add('hidden');
    logoutBtn.classList.remove('inline-flex');
    loginPanel.classList.remove('hidden');
    workspace.classList.add('hidden');
  }
}

async function verifyExistingSession() {
  if (!authToken) {
    authUser = '';
    updateAuthUI();
    return;
  }

  try {
    const res = await fetch('/api/auth/session', {
      headers: getAuthHeaders(false)
    });
    const data = await res.json();
    if (data.authenticated && data.user) {
      authUser = data.user;
      localStorage.setItem(USER_STORAGE_KEY, authUser);
    } else {
      authToken = '';
      authUser = '';
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // คงค่าเดิมไว้หากเครือข่ายชะงักชั่วคราว
  }
  updateAuthUI();
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  const btn = document.getElementById('loginSubmitBtn');

  if (!username || !password) {
    showToast('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'กำลังตรวจสอบ...';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (!res.ok || !data.token) {
      showToast(data.error || 'เข้าสู่ระบบไม่สำเร็จ', 'error');
      return;
    }

    authToken = data.token;
    authUser = data.user;
    localStorage.setItem(AUTH_STORAGE_KEY, authToken);
    localStorage.setItem(USER_STORAGE_KEY, authUser);

    document.getElementById('loginPassword').value = '';
    updateAuthUI();
    await loadFoods();
    showToast(`เข้าสู่ระบบสำเร็จ (${authUser})`);
  } catch {
    showToast('เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อเข้าสู่ระบบ', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'เข้าสู่ระบบ';
  }
}

async function logoutUser() {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: getAuthHeaders(false)
    });
  } catch {
    // ไม่บล็อกการออกจากระบบฝั่งไคลเอนต์
  }

  authToken = '';
  authUser = '';
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
  cancelEditMode();
  closeDeleteModal();
  updateAuthUI();
  showToast('ออกจากระบบเรียบร้อยแล้ว');
}

function switchPage(pageName) {
  activePage = pageName === 'add' ? 'add' : 'menu';
  const menuSection = document.getElementById('page-menu');
  const addSection = document.getElementById('page-add');
  const menuTab = document.getElementById('tab-menu');
  const addTab = document.getElementById('tab-add');

  if (activePage === 'add') {
    menuSection.classList.add('hidden');
    addSection.classList.remove('hidden');

    addTab.className =
      'page-tab inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition shadow-sm bg-white text-emerald-800';
    menuTab.className =
      'page-tab inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition bg-white/15 text-white hover:bg-white/25';
    window.location.hash = '#add';
    updateAuthUI();
  } else {
    addSection.classList.add('hidden');
    menuSection.classList.remove('hidden');

    menuTab.className =
      'page-tab inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition shadow-sm bg-white text-emerald-800';
    addTab.className =
      'page-tab inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition bg-white/15 text-white hover:bg-white/25';
    window.location.hash = '#menu';
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function readFormValues() {
  return {
    id: document.getElementById('editingFoodId').value.trim(),
    name: document.getElementById('foodName').value.trim(),
    mealType: document.getElementById('mealType').value,
    protein: Number(document.getElementById('protein').value) || 0,
    sugar: Number(document.getElementById('sugar').value) || 0,
    carbs: Number(document.getElementById('carbs').value) || 0,
    fat: Number(document.getElementById('fat').value) || 0
  };
}

function syncFormModeUI(isEditing, foodName = '') {
  const badge = document.getElementById('formModeBadge');
  const heading = document.getElementById('formHeading');
  const submitBtn = document.getElementById('submitFoodBtn');

  if (isEditing) {
    badge.textContent = `โหมดแก้ไขเมนู: ${foodName}`;
    badge.className =
      'text-xs font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2.5 py-1 rounded-md';
    heading.textContent = `✏️ แก้ไขข้อมูลเมนู "${foodName}"`;
    submitBtn.textContent = '💾 บันทึกการแก้ไข';
  } else {
    badge.textContent = 'โหมดเพิ่มเมนูใหม่';
    badge.className =
      'text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md';
    heading.textContent = '➕ หน้าเพิ่มข้อมูลและวิเคราะห์สารอาหาร';
    submitBtn.textContent = '+ บันทึกเมนูใหม่';
  }
}

function cancelEditMode() {
  document.getElementById('editingFoodId').value = '';
  document.getElementById('foodName').value = '';
  document.getElementById('mealType').value = 'มื้อกลางวัน';
  document.getElementById('protein').value = '';
  document.getElementById('sugar').value = '';
  document.getElementById('carbs').value = '';
  document.getElementById('fat').value = '';
  document.getElementById('customResult').classList.add('hidden');
  syncFormModeUI(false);
}

function startEditFood(id) {
  if (!authToken) {
    showToast('กรุณาเข้าสู่ระบบก่อนแก้ไขเมนู', 'error');
    switchPage('add');
    return;
  }

  const target = allFoodsCache.find((item) => String(item.id) === String(id));
  if (!target) {
    showToast('ไม่พบข้อมูลเมนูที่ต้องการแก้ไข', 'error');
    return;
  }

  switchPage('add');
  document.getElementById('editingFoodId').value = String(target.id);
  document.getElementById('foodName').value = target.name || '';
  document.getElementById('mealType').value = target.mealType || 'มื้อกลางวัน';
  document.getElementById('protein').value = target.protein ?? 0;
  document.getElementById('sugar').value = target.sugar ?? 0;
  document.getElementById('carbs').value = target.carbs ?? 0;
  document.getElementById('fat').value = target.fat ?? 0;

  syncFormModeUI(true, target.name || '');
  analyzeCustom();
  showToast(`โหลดเมนู "${target.name}" เข้าสู่โหมดแก้ไขแล้ว`);
}

function fillSampleMeal() {
  cancelEditMode();
  document.getElementById('foodName').value = 'สเต็กอกไก่ + มันหวานอบ';
  document.getElementById('mealType').value = 'หลังออกกำลังกาย';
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

async function handleSortChange() {
  currentSort = document.getElementById('sortSelect').value;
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

function renderAverageSummary(items) {
  const el = document.getElementById('avgSummaryText');
  if (!items.length) {
    el.textContent = '';
    return;
  }
  const avgCal = Math.round(items.reduce((sum, x) => sum + (x.calories || 0), 0) / items.length);
  const avgPro = (items.reduce((sum, x) => sum + (x.protein || 0), 0) / items.length).toFixed(1);
  el.textContent = `เฉลี่ยต่อเมนู: ${avgCal} kcal • โปรตีน ${avgPro}g`;
}

function getGradeBadgeClass(grade) {
  if (grade === 'A+') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (grade === 'A') return 'bg-teal-100 text-teal-800 border-teal-300';
  if (grade === 'C') return 'bg-rose-100 text-rose-800 border-rose-300';
  return 'bg-amber-100 text-amber-800 border-amber-300';
}

async function copyFoodSummary(food) {
  const text = [
    `เมนู: ${food.name} (${food.mealType || 'มื้อทั่วไป'})`,
    `พลังงาน: ${food.calories} kcal | เกรด: ${food.evaluation?.grade || '-'} (${food.evaluation?.score ?? '-'} คะแนน)`,
    `โปรตีน ${food.protein}g | น้ำตาล ${food.sugar}g | คาร์บ ${food.carbs}g | ไขมัน ${food.fat}g`,
    `หมวดหมู่: ${(food.tags || []).join(', ')}`
  ].join('\n');

  try {
    await navigator.clipboard.writeText(text);
    showToast(`คัดลอกสรุปเมนู "${food.name}" แล้ว`);
  } catch {
    showToast('ไม่สามารถคัดลอกลงคลิปบอร์ดได้ในเบราว์เซอร์นี้', 'error');
  }
}

function copyById(id) {
  const item = allFoodsCache.find((f) => String(f.id) === String(id));
  if (item) copyFoodSummary(item);
}

function renderDisplayMenuList(items) {
  const container = document.getElementById('foodList');
  const countBadge = document.getElementById('resultCount');
  const navCountBadge = document.getElementById('navCountBadge');

  countBadge.textContent = `${items.length} เมนู`;
  navCountBadge.textContent = `${items.length}`;
  renderAverageSummary(items);

  if (!items.length) {
    container.innerHTML = `
      <div class="col-span-full bg-white p-8 rounded-2xl border border-dashed border-slate-300 text-center">
        <p class="text-slate-600 font-medium">ไม่พบเมนูที่ตรงกับเงื่อนไขหรือคำค้นหาที่เลือก</p>
        <div class="mt-3 flex justify-center gap-3">
          <button
            type="button"
            onclick="resetFilters()"
            class="text-xs font-semibold text-emerald-700 hover:underline"
          >
            ล้างตัวกรองเพื่อดูเมนูทั้งหมด
          </button>
          <button
            type="button"
            onclick="switchPage('add')"
            class="text-xs font-semibold text-slate-700 hover:underline"
          >
            ไปหน้าจัดการข้อมูล
          </button>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = items
    .map((f) => {
      const safeName = escapeHtml(f.name);
      const safeMealType = escapeHtml(f.mealType || 'มื้อทั่วไป');
      const grade = f.evaluation?.grade || 'B';
      const score = f.evaluation?.score ?? 60;
      const pct = f.macroPct || { proteinPct: 0, carbsPct: 0, fatPct: 0 };

      return `
        <article class="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/90 hover:border-emerald-300 transition flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-start justify-between gap-3 mb-2">
              <div>
                <span class="inline-block text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md mb-1">
                  ${safeMealType}
                </span>
                <h3 class="font-bold text-base sm:text-lg text-slate-900 leading-snug">${safeName}</h3>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-xs font-extrabold border px-2 py-1 rounded-lg ${getGradeBadgeClass(grade)}">
                  ${grade} (${score})
                </span>
                <span class="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
                  ${f.calories} kcal
                </span>
              </div>
            </div>

            <div class="grid grid-cols-4 gap-2 text-center my-3 text-xs sm:text-sm">
              <div class="bg-blue-50/90 border border-blue-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-blue-600 font-medium">โปรตีน</div>
                <div class="font-extrabold text-blue-800 mt-0.5">${f.protein}g</div>
                <div class="text-[10px] text-blue-600/80">${pct.proteinPct}% cal</div>
              </div>
              <div class="bg-rose-50/90 border border-rose-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-rose-600 font-medium">น้ำตาล</div>
                <div class="font-extrabold text-rose-800 mt-0.5">${f.sugar}g</div>
                <div class="text-[10px] text-rose-600/80">ต่อมื้อ</div>
              </div>
              <div class="bg-amber-50/90 border border-amber-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-amber-700 font-medium">คาร์บ</div>
                <div class="font-extrabold text-amber-900 mt-0.5">${f.carbs}g</div>
                <div class="text-[10px] text-amber-700/80">${pct.carbsPct}% cal</div>
              </div>
              <div class="bg-purple-50/90 border border-purple-100 p-2.5 rounded-xl">
                <div class="text-[11px] text-purple-600 font-medium">ไขมัน</div>
                <div class="font-extrabold text-purple-800 mt-0.5">${f.fat}g</div>
                <div class="text-[10px] text-purple-600/80">${pct.fatPct}% cal</div>
              </div>
            </div>

            <p class="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
              💡 ${escapeHtml(f.evaluation?.advice || '')}
            </p>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
            <div class="flex flex-wrap gap-1.5">
              ${(f.tags || [])
                .map(
                  (t) =>
                    `<span class="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200/80 px-2.5 py-0.5 rounded-full font-semibold">${escapeHtml(t)}</span>`
                )
                .join('')}
            </div>

            <button
              type="button"
              onclick="copyById('${escapeHtml(String(f.id))}')"
              class="text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg transition shrink-0"
            >
              คัดลอกสรุป
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderManageList() {
  const box = document.getElementById('manageFoodList');
  if (!box) return;

  const filterText = String(document.getElementById('manageSearchInput')?.value || '')
    .trim()
    .toLowerCase();

  const filtered = filterText
    ? allFoodsCache.filter(
        (item) =>
          String(item.name || '').toLowerCase().includes(filterText) ||
          String(item.mealType || '').toLowerCase().includes(filterText)
      )
    : allFoodsCache;

  if (!filtered.length) {
    box.innerHTML = `
      <div class="p-6 text-center text-sm text-slate-500">
        ไม่พบรายการเมนูที่ตรงกับคำค้นหาสำหรับแก้ไขหรือลบ
      </div>
    `;
    return;
  }

  box.innerHTML = filtered
    .map((f) => {
      const safeName = escapeHtml(f.name);
      const safeMealType = escapeHtml(f.mealType || 'มื้อทั่วไป');
      const safeId = escapeHtml(String(f.id));

      return `
        <div class="p-4 bg-white hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold text-slate-900 text-sm sm:text-base">${safeName}</span>
              <span class="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                ${safeMealType}
              </span>
              <span class="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md">
                ${f.calories} kcal
              </span>
            </div>
            <p class="text-xs text-slate-500 mt-1">
              โปรตีน ${f.protein}g • น้ำตาล ${f.sugar}g • คาร์บ ${f.carbs}g • ไขมัน ${f.fat}g
            </p>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onclick="startEditFood('${safeId}')"
              class="text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg transition"
            >
              แก้ไข
            </button>
            <button
              type="button"
              onclick="openDeleteModal('${encodeURIComponent(String(f.id))}', '${encodeURIComponent(String(f.name ?? ''))}')"
              class="text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white border border-rose-200 px-3 py-1.5 rounded-lg transition"
            >
              ลบ
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

async function loadFoods() {
  const q = encodeURIComponent(document.getElementById('searchInput').value.trim());
  const sort = encodeURIComponent(currentSort);
  const res = await fetch(`/api/foods?goal=${currentGoal}&q=${q}&sort=${sort}`);
  const data = await res.json();
  const items = data.items || [];

  allFoodsCache = items;
  renderDisplayMenuList(items);
  renderManageList();
}

async function resetFilters() {
  document.getElementById('searchInput').value = '';
  document.getElementById('sortSelect').value = 'default';
  currentGoal = 'all';
  currentSort = 'default';
  updateGoalButtons();
  await loadFoods();
}

async function resetSeedFoods() {
  if (!authToken) {
    showToast('กรุณาเข้าสู่ระบบก่อนรีเซ็ตข้อมูลตัวอย่าง', 'error');
    updateAuthUI();
    return;
  }

  try {
    const res = await fetch('/api/foods/reset-seed', {
      method: 'POST',
      headers: getAuthHeaders(false)
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401) {
        authToken = '';
        authUser = '';
        localStorage.removeItem(AUTH_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
        updateAuthUI();
      }
      showToast(data.error || 'ไม่สามารถรีเซ็ตข้อมูลได้', 'error');
      return;
    }
    cancelEditMode();
    await resetFilters();
    showToast('รีเซ็ตข้อมูลตัวอย่างเริ่มต้นเรียบร้อยแล้ว');
  } catch {
    showToast('เกิดข้อผิดพลาดในการรีเซ็ตข้อมูล', 'error');
  }
}

function openDeleteModal(encodedId, encodedName) {
  if (!authToken) {
    showToast('กรุณาเข้าสู่ระบบก่อนลบเมนู', 'error');
    updateAuthUI();
    return;
  }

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
      method: 'DELETE',
      headers: getAuthHeaders(false)
    });
    const data = await res.json();

    if (!res.ok) {
      if (res.status === 401) {
        authToken = '';
        authUser = '';
        localStorage.removeItem(AUTH_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
        closeDeleteModal();
        updateAuthUI();
      }
      showToast(data.error || 'ลบเมนูไม่สำเร็จ', 'error');
      return;
    }

    if (String(document.getElementById('editingFoodId').value) === String(id)) {
      cancelEditMode();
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
  const pct = data.macroPct || { proteinPct: 0, carbsPct: 0, fatPct: 0 };

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <span class="text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 px-2.5 py-0.5 rounded-full">
          ${escapeHtml(data.mealType || 'มื้อทั่วไป')}
        </span>
        <div class="font-bold text-lg text-emerald-950 mt-1">
          ${escapeHtml(data.name)} — พลังงานโดยประมาณ ${data.calories} กิโลแคลอรี
        </div>
      </div>
      <span class="text-xs font-extrabold border px-3 py-1 rounded-xl ${getGradeBadgeClass(data.evaluation?.grade || 'B')}">
        เกรด ${escapeHtml(data.evaluation?.grade || 'B')} (${data.evaluation?.score ?? 60}/100)
      </span>
    </div>

    <p class="text-xs text-slate-700 mt-2">
      โปรตีน ${data.protein}g (${pct.proteinPct}%) • น้ำตาล ${data.sugar}g • คาร์โบไฮเดรต ${data.carbs}g (${pct.carbsPct}%) • ไขมัน ${data.fat}g (${pct.fatPct}%)
    </p>

    <p class="text-xs text-emerald-900 bg-white/80 rounded-xl px-3 py-2 mt-2.5 border border-emerald-200/70">
      คำแนะนำ: ${escapeHtml(data.evaluation?.advice || '')}
    </p>

    <div class="mt-3 flex flex-wrap gap-2">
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

async function submitFoodForm(goToMenuAfterSave = false) {
  if (!authToken) {
    showToast('กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูลเมนู', 'error');
    updateAuthUI();
    return;
  }

  const payload = readFormValues();
  if (!payload.name) {
    showToast('กรุณากรอกชื่อเมนูอาหารก่อนบันทึกครับ', 'error');
    document.getElementById('foodName').focus();
    return;
  }

  const isEditing = Boolean(payload.id);
  const url = isEditing ? `/api/foods/${encodeURIComponent(payload.id)}` : '/api/foods';
  const method = isEditing ? 'PUT' : 'POST';

  const res = await fetch(url, {
    method,
    headers: getAuthHeaders(true),
    body: JSON.stringify({
      name: payload.name,
      mealType: payload.mealType,
      protein: payload.protein,
      sugar: payload.sugar,
      carbs: payload.carbs,
      fat: payload.fat
    })
  });
  const data = await res.json();

  if (!res.ok) {
    if (res.status === 401) {
      authToken = '';
      authUser = '';
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      updateAuthUI();
    }
    showToast(data.error || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    return;
  }

  if (isEditing) {
    cancelEditMode();
    showToast(`อัปเดตเมนู "${data.name}" เรียบร้อยแล้ว`);
  } else {
    showToast(`บันทึกเมนู "${data.name}" เรียบร้อยแล้ว`);
  }

  await loadFoods();

  if (goToMenuAfterSave) {
    switchPage('menu');
  }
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

const initialHash = window.location.hash === '#add' ? 'add' : 'menu';
switchPage(initialHash);
syncFormModeUI(false);
verifyExistingSession();
checkHealth();
updateGoalButtons();
loadFoods();
loadCampaign();