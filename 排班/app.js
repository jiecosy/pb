// 数据模型与持久化
const STORAGE_KEY = 'streamer-scheduler:v1';

/**
 * @typedef Host
 * @property {string} id
 * @property {string} name
 * @property {string} color
 * @property {boolean=} isPartTime // 兼职替补
 */

/**
 * @typedef Settings
 * @property {string} startTime // HH:mm
 * @property {string} endTime   // HH:mm
 * @property {number} shiftHours
 * @property {number} monthlyOffDays
 * @property {number} maxShiftsPerDay
 * @property {string} monthStart // yyyy-mm-dd
 */

/**
 * @typedef State
 * @property {Host[]} hosts
 * @property {Settings} settings
 * @property {Record<string, string>} assignments  // key: yyyy-mm-dd|HH:mm  value: hostId
 */

/** @type {State} */
let state = loadState() || {
  hosts: [
    { id: cryptoRandomId(), name: '吴瑾瑾', color: '#4e7cff' },
    { id: cryptoRandomId(), name: '张笑儿', color: '#f59e0b' },
    { id: cryptoRandomId(), name: '黄俐丹', color: '#60a5fa' },
    { id: cryptoRandomId(), name: '兼职', color: '#34d399', isPartTime: true },
  ],
  settings: {
    startTime: '07:00',
    endTime: '23:00',
    shiftHours: 2,
    monthlyOffDays: 4,
    maxShiftsPerDay: 2,
    monthStart: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0,10)
  },
  assignments: {}
};

// DOM refs
const hostListEl = document.getElementById('hostList');
const hostNameInput = document.getElementById('hostNameInput');
const hostColorInput = document.getElementById('hostColorInput');
const addHostBtn = document.getElementById('addHostBtn');
const addPartTimerBtn = document.getElementById('addPartTimerBtn');

const startTimeInput = document.getElementById('startTime');
const endTimeInput = document.getElementById('endTime');
const shiftHoursInput = document.getElementById('shiftHours');
const monthlyOffDaysInput = document.getElementById('monthlyOffDays');
const maxShiftsPerDayInput = document.getElementById('maxShiftsPerDay');
const monthStartInput = document.getElementById('monthStart');

const generateBtn = document.getElementById('generateBtn');
const clearBtn = document.getElementById('clearBtn');
const exportExcelBtn = document.getElementById('exportExcelBtn');

const calendarEl = document.getElementById('calendar');
const monthTitleEl = document.getElementById('monthTitle');
const prevMonthBtn = document.getElementById('prevMonthBtn');
const nextMonthBtn = document.getElementById('nextMonthBtn');
const statsListEl = document.getElementById('statsList');

// 初始化输入值
function syncInputsFromState(){
  startTimeInput.value = state.settings.startTime;
  endTimeInput.value = state.settings.endTime;
  shiftHoursInput.value = state.settings.shiftHours;
  monthlyOffDaysInput.value = state.settings.monthlyOffDays ?? 4;
  maxShiftsPerDayInput.value = state.settings.maxShiftsPerDay;
  monthStartInput.value = state.settings.monthStart;
}

function readSettingsFromInputs(){
  state.settings = {
    startTime: startTimeInput.value,
    endTime: endTimeInput.value,
    shiftHours: Number(shiftHoursInput.value),
    monthlyOffDays: Number(monthlyOffDaysInput.value),
    maxShiftsPerDay: Number(maxShiftsPerDayInput.value),
    monthStart: monthStartInput.value
  };
}

// 工具函数
function cryptoRandomId(){
  return (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}
function saveState(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function loadState(){
  try{
    const s = localStorage.getItem(STORAGE_KEY);
    return s ? JSON.parse(s) : null;
  }catch(e){ return null; }
}
function fmtDate(d){
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function parseHm(hhmm){
  const [h,m] = hhmm.split(':').map(Number);
  return h*60+m;
}
function minutesToHm(min){
  const h = Math.floor(min/60), m = min%60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

// 主播管理 UI
function renderHosts(){
  hostListEl.innerHTML='';
  state.hosts.forEach(h=>{
    const row = document.createElement('div');
    row.className = 'host-item';
    row.innerHTML = `
      <div class="left">
        <span class="tag"><i class="dot" style="background:${h.color}"></i>${h.name}${h.isPartTime ? '（兼职）' : ''}</span>
      </div>
      <div class="right">
        <button data-act="edit" class="btn ghost" style="margin-right:6px">编辑</button>
        <button data-act="remove" class="btn danger">删除</button>
      </div>
    `;
    row.querySelector('[data-act="remove"]').onclick = () => {
      // 禁止删除唯一的兼职
      if(h.isPartTime && state.hosts.filter(x=>x.isPartTime).length<=1){
        alert('至少保留一位兼职替补');
        return;
      }
      state.hosts = state.hosts.filter(x=>x.id!==h.id);
      saveState();
      renderHosts();
      renderStats();
      renderCalendar();
    };
    row.querySelector('[data-act="edit"]').onclick = () => {
      // 创建编辑对话框
      const editDialog = document.createElement('div');
      editDialog.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:white;border:1px solid var(--border);border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.2);padding:24px;min-width:300px;z-index:10000;';
      
      editDialog.innerHTML = `
        <h3 style="margin:0 0 16px 0;color:var(--text)">编辑主播</h3>
        <div style="margin-bottom:16px">
          <label style="display:block;margin-bottom:8px;color:var(--text);font-weight:500">主播名称</label>
          <input type="text" id="editName" value="${h.name}" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px">
        </div>
        <div style="margin-bottom:20px">
          <label style="display:block;margin-bottom:8px;color:var(--text);font-weight:500">标识颜色</label>
          <div style="display:flex;align-items:center;gap:12px">
            <input type="color" id="editColor" value="${h.color}" style="width:40px;height:40px;border:none;border-radius:8px;cursor:pointer">
            <input type="text" id="editColorText" value="${h.color}" style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;font-family:monospace">
          </div>
        </div>
        <div style="display:flex;gap:12px;justify-content:flex-end">
          <button id="cancelEdit" style="padding:8px 16px;border:1px solid var(--border);background:white;border-radius:8px;cursor:pointer;color:var(--text)">取消</button>
          <button id="saveEdit" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:8px;cursor:pointer">保存</button>
        </div>
      `;
      
      document.body.appendChild(editDialog);
      
      const nameInput = editDialog.querySelector('#editName');
      const colorInput = editDialog.querySelector('#editColor');
      const colorTextInput = editDialog.querySelector('#editColorText');
      const cancelBtn = editDialog.querySelector('#cancelEdit');
      const saveBtn = editDialog.querySelector('#saveEdit');
      
      // 颜色输入框同步
      colorInput.addEventListener('input', () => {
        colorTextInput.value = colorInput.value;
      });
      
      colorTextInput.addEventListener('input', (e) => {
        const value = e.target.value;
        if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
          colorInput.value = value;
        }
      });
      
      // 取消按钮
      cancelBtn.onclick = () => {
        editDialog.remove();
      };
      
      // 保存按钮
      saveBtn.onclick = () => {
        const newName = nameInput.value.trim();
        const newColor = colorTextInput.value;
        
        if (!newName) {
          alert('主播名称不能为空');
          return;
        }
        
        if (!/^#[0-9A-Fa-f]{6}$/.test(newColor)) {
          alert('请输入有效的颜色代码（如：#FF0000）');
          return;
        }
        
        h.name = newName;
        h.color = newColor;
        saveState();
        renderHosts();
        renderCalendar();
        renderStats();
        editDialog.remove();
      };
      
      // 点击外部关闭
      editDialog.addEventListener('click', (e) => {
        if (e.target === editDialog) {
          editDialog.remove();
        }
      });
    };
    hostListEl.appendChild(row);
  });
}

addHostBtn.onclick = () => {
  const name = hostNameInput.value.trim();
  if(!name) {
    alert('请输入主播名称');
    return;
  }
  const color = hostColorInput.value || '#4e7cff';
  state.hosts.push({ id: cryptoRandomId(), name, color });
  hostNameInput.value='';
  hostColorInput.value = '#4e7cff'; // 重置为默认颜色
  saveState();
  renderHosts();
};

addPartTimerBtn.onclick = () => {
  // 创建添加兼职对话框
  const addDialog = document.createElement('div');
  addDialog.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:white;border:1px solid var(--border);border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.2);padding:24px;min-width:300px;z-index:10000;';
  
  addDialog.innerHTML = `
    <h3 style="margin:0 0 16px 0;color:var(--text)">添加兼职主播</h3>
    <div style="margin-bottom:16px">
      <label style="display:block;margin-bottom:8px;color:var(--text);font-weight:500">主播名称</label>
      <input type="text" id="addPartName" value="兼职" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px">
    </div>
    <div style="margin-bottom:20px">
      <label style="display:block;margin-bottom:8px;color:var(--text);font-weight:500">标识颜色</label>
      <div style="display:flex;align-items:center;gap:12px">
        <input type="color" id="addPartColor" value="#34d399" style="width:40px;height:40px;border:none;border-radius:8px;cursor:pointer">
        <input type="text" id="addPartColorText" value="#34d399" style="flex:1;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;font-family:monospace">
      </div>
    </div>
    <div style="display:flex;gap:12px;justify-content:flex-end">
      <button id="cancelAddPart" style="padding:8px 16px;border:1px solid var(--border);background:white;border-radius:8px;cursor:pointer;color:var(--text)">取消</button>
      <button id="saveAddPart" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:8px;cursor:pointer">添加</button>
    </div>
  `;
  
  document.body.appendChild(addDialog);
  
  const nameInput = addDialog.querySelector('#addPartName');
  const colorInput = addDialog.querySelector('#addPartColor');
  const colorTextInput = addDialog.querySelector('#addPartColorText');
  const cancelBtn = addDialog.querySelector('#cancelAddPart');
  const saveBtn = addDialog.querySelector('#saveAddPart');
  
  // 颜色输入框同步
  colorInput.addEventListener('input', () => {
    colorTextInput.value = colorInput.value;
  });
  
  colorTextInput.addEventListener('input', (e) => {
    const value = e.target.value;
    if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
      colorInput.value = value;
    }
  });
  
  // 取消按钮
  cancelBtn.onclick = () => {
    addDialog.remove();
  };
  
  // 保存按钮
  saveBtn.onclick = () => {
    const name = nameInput.value.trim();
    const color = colorTextInput.value;
    
    if (!name) {
      alert('主播名称不能为空');
      return;
    }
    
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      alert('请输入有效的颜色代码（如：#FF0000）');
      return;
    }
    
    state.hosts.push({ id: cryptoRandomId(), name, color, isPartTime: true });
    saveState();
    renderHosts();
    addDialog.remove();
  };
  
  // 点击外部关闭
  addDialog.addEventListener('click', (e) => {
    if (e.target === addDialog) {
      addDialog.remove();
    }
  });
};

// 生成时段
function buildTimeSlots(){
  const start = parseHm(state.settings.startTime);
  const end = parseHm(state.settings.endTime);
  const step = state.settings.shiftHours * 60;
  const slots = [];
  for(let t=start; t+step<=end; t+=step){
    slots.push({ start: minutesToHm(t), end: minutesToHm(t+step) });
  }
  return slots; // [{start:'07:00', end:'09:00'}, ...]
}

// 月份与周
function getMonthMeta(dateStr){
  const d = new Date(dateStr);
  const year = d.getFullYear();
  const month = d.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month+1, 0);
  const title = `${year}年${month+1}月`;
  return { year, month, first, last, title };
}

// 自动排班算法（简洁公平分配，含约束）
function autoAssign(){
  const { first, last } = getMonthMeta(state.settings.monthStart);
  const slots = buildTimeSlots();
  const days = [];
  for(let d=new Date(first); d<=last; d.setDate(d.getDate()+1)){
    days.push(new Date(d));
  }

  const totalDays = days.length;
  const maxWorkDaysPerHost = Math.max(0, totalDays - (state.settings.monthlyOffDays||0));
  const assignedDaysCount = new Map(state.hosts.map(h=>[h.id,0])); // 本月已工作天数（按天计）
  const dayShiftCount = new Map(); // key: date|host -> count
  // 每个时间段的均衡计数：hostId -> slotIndex -> count
  const slotBalance = new Map();
  state.hosts.forEach(h=>{
    slotBalance.set(h.id, Array(slots.length).fill(0));
  });

  // 为每个非兼职主播随机生成休息日集合，确保同一天不会有多个主播休息
  const offDaysMap = new Map(); // hostId -> Set(dateStr)
  const dayStrings = days.map(d=>fmtDate(d));
  const dailyRestCount = new Map(); // dateStr -> count
  
  function shuffled(arr){
    const a = arr.slice();
    for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    return a;
  }
  
  // 初始化每日休息计数
  dayStrings.forEach(date => {
    dailyRestCount.set(date, 0);
  });
  
  // 为每个非兼职主播分配休息日，确保每天最多只有一个主播休息
  const nonPartTimeHosts = state.hosts.filter(h=>!h.isPartTime);
  const maxOffDaysPerHost = Math.min(state.settings.monthlyOffDays||0, dayStrings.length);
  
  // 如果休息天数设置过多，需要调整策略
  const totalRestDaysNeeded = nonPartTimeHosts.length * maxOffDaysPerHost;
  const availableDays = dayStrings.length;
  
  if (totalRestDaysNeeded > availableDays) {
    console.warn(`警告：需要 ${totalRestDaysNeeded} 个休息日，但只有 ${availableDays} 天可用。将调整分配策略。`);
  }
  
  // 随机打乱主播顺序，确保公平分配
  const shuffledHosts = shuffled(nonPartTimeHosts);
  
  shuffledHosts.forEach((h, index) => {
    const availableDaysForHost = dayStrings.filter(date => 
      dailyRestCount.get(date) === 0
    );
    
    // 如果可用天数不足，优先保证前面的主播有足够的休息日
    const count = Math.min(maxOffDaysPerHost, availableDaysForHost.length);
    const shuffledDays = shuffled(availableDaysForHost);
    const pick = new Set(shuffledDays.slice(0, count));
    
    // 更新每日休息计数
    pick.forEach(date => {
      dailyRestCount.set(date, 1);
    });
    
    offDaysMap.set(h.id, pick);
    
    console.log(`主播 ${h.name} 休息日:`, Array.from(pick).sort());
  });
  
  // 验证分配结果
  const conflictDays = [];
  dayStrings.forEach(date => {
    const restCount = dailyRestCount.get(date);
    if (restCount > 1) {
      conflictDays.push(date);
    }
  });
  
  if (conflictDays.length > 0) {
    console.error('发现休息日冲突:', conflictDays);
  } else {
    console.log('休息日分配验证通过：每天最多只有一个主播休息');
  }

  // 清空先前结果
  state.assignments = {};

  days.forEach((date, idx)=>{
    // 每天给每个主播的上限计数器清零
    for(const h of state.hosts){ dayShiftCount.set(`${fmtDate(date)}|${h.id}`,0); }

    const usedToday = new Set();
    const lastSlotIdxToday = new Map();
    const MIN_OVERNIGHT_REST_HOURS = 10;
    const prevDate = new Date(date); prevDate.setDate(prevDate.getDate()-1);
    const prevDateStr = fmtDate(prevDate);
    const yesterdayLastAssigned = new Map();
    if(idx>0){
      for(let s=slots.length-1;s>=0;s--){
        const slotKey = `${prevDateStr}|${slots[s].start}`;
        const hostId = state.assignments[slotKey];
        if(hostId && !yesterdayLastAssigned.has(hostId)){
          yesterdayLastAssigned.set(hostId, s);
        }
      }
    }

    slots.forEach((slot, slotIdx)=>{
      // 候选主播：未超周上限、当天班次数未超、尽量平衡分配
      let candidates = state.hosts
        .map(h=>({
          host:h,
          monthDays: assignedDaysCount.get(h.id) || 0,
          dayCount: dayShiftCount.get(`${fmtDate(date)}|${h.id}`) || 0,
        }))
        .filter(x=> {
          // 兼职不受月休天数限制
          if(x.host.isPartTime) return (x.dayCount < state.settings.maxShiftsPerDay*10);
          const isOff = (offDaysMap.get(x.host.id)||new Set()).has(fmtDate(date));
          if(isOff) return false;
          return x.monthDays < maxWorkDaysPerHost && x.dayCount < state.settings.maxShiftsPerDay;
        });

      // 优先使用非兼职；当天能排满就尽量不用兼职
      const formal = candidates.filter(c=>!c.host.isPartTime);
      let pool = formal.length>0 ? formal : candidates.filter(c=>c.host.isPartTime);
      if(pool.length===0){
        const pt = state.hosts.find(h=>h.isPartTime);
        if(pt){ pool = [{ host: pt, monthDays: 0, dayCount: dayShiftCount.get(`${fmtDate(date)}|${pt.id}`)||0 }]; }
        else { return; }
      }

      // 若单班2小时，避免同一主播连续两个时段（连续4小时）
      const avoidBackToBack = Number(state.settings.shiftHours) === 2;
      if(avoidBackToBack){
        const filtered = pool.filter(c => lastSlotIdxToday.get(c.host.id) !== slotIdx-1);
        if(filtered.length>0) pool = filtered;
      }

      // 平衡策略：优先每个时间段分配次数少、月度工作天数少、今天还没排；
      // 当 avoidBackToBack=true 时，反向惩罚相邻分配
      pool.sort((a,b)=>{
        const aSlot = slotBalance.get(a.host.id)[slotIdx];
        const bSlot = slotBalance.get(b.host.id)[slotIdx];
        const aWasAdj = lastSlotIdxToday.get(a.host.id)===slotIdx-1;
        const bWasAdj = lastSlotIdxToday.get(b.host.id)===slotIdx-1;
        const aAdj = avoidBackToBack ? (aWasAdj ? 1 : 0) : (aWasAdj ? -1 : 0);
        const bAdj = avoidBackToBack ? (bWasAdj ? 1 : 0) : (bWasAdj ? -1 : 0);
        if(aAdj!==bAdj) return aAdj - bAdj;
        if(aSlot!==bSlot) return aSlot - bSlot;
        if(a.monthDays!==b.monthDays) return a.monthDays - b.monthDays;
        if(a.dayCount!==b.dayCount) return a.dayCount - b.dayCount;
        return a.host.name.localeCompare(b.host.name, 'zh');
      });

      // 隔夜休息：第一时段避免昨晚最后一班后休息不足
      const isFirst = slotIdx===0;
      let chosen = pool.find(c=>!usedToday.has(c.host.id)) || pool[0];
      if(isFirst){
        const firstStart = parseHm(slot.start);
        const adjusted = pool.find(c=>{
          if(c.host.isPartTime) return true;
          const yIdx = yesterdayLastAssigned.get(c.host.id);
          if(yIdx===undefined) return true;
          const yEnd = parseHm(slots[yIdx].end);
          const rest = (24*60 - yEnd) + firstStart;
          return rest >= MIN_OVERNIGHT_REST_HOURS*60;
        });
        if(adjusted) chosen = adjusted;
      }

      const key = `${fmtDate(date)}|${slot.start}`;
      state.assignments[key] = chosen.host.id;

      // 更新计数
      usedToday.add(chosen.host.id);
      dayShiftCount.set(`${fmtDate(date)}|${chosen.host.id}`, (dayShiftCount.get(`${fmtDate(date)}|${chosen.host.id}`)||0)+1);
      // 如果这是此人当天第一次被安排，计入“工作天数”
      if(!chosen.host.isPartTime && dayShiftCount.get(`${fmtDate(date)}|${chosen.host.id}`)===1){
        assignedDaysCount.set(chosen.host.id, (assignedDaysCount.get(chosen.host.id)||0)+1);
      }
      const arr = slotBalance.get(chosen.host.id); arr[slotIdx] = (arr[slotIdx]||0)+1;
      lastSlotIdxToday.set(chosen.host.id, slotIdx);
    });
  });
}

// 渲染日历表格
function renderCalendar(){
  const { first, last, title } = getMonthMeta(state.settings.monthStart);
  monthTitleEl.textContent = title;
  const slots = buildTimeSlots();

  // 计算显示的周范围（周一开始）
  const start = new Date(first);
  const day = (start.getDay()+6)%7; // 周一=0
  start.setDate(start.getDate()-day);
  const end = new Date(last);
  const tail = (7-((end.getDay()+6)%7)-1+7)%7;
  end.setDate(end.getDate()+tail);

  let html = '<table class="grid">';
  // thead
  html += '<thead><tr><th class="time-col">时间</th>';
  const weekdayNames = ['周一','周二','周三','周四','周五','周六','周日'];
  for(let i=0;i<7;i++){ html += `<th>${weekdayNames[i]}</th>`; }
  html += '</tr></thead>';

  // body: 以周为单位，每个时间段一行
  html += '<tbody>';
  // 每周的日期标题行
  // 预先构造所有日期
  const days = [];
  for(let d=new Date(start); d<=end; d.setDate(d.getDate()+1)){
    days.push(new Date(d));
  }

  // 顶部日期行
  html += '<tr class="date-row"><td class="time-col"></td>';
  for(const d of days.slice(0,7)){
    html += `<td class="date-cell">${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}</td>`;
  }
  html += '</tr>';

  // 为每个时间段生成6周*7天单元格
  for(const slot of slots){
    html += `<tr>`;
    html += `<td class="time-col">${slot.start}-${slot.end}</td>`;
    for(const d of days.slice(0,7)){
      const key = `${fmtDate(d)}|${slot.start}`;
      const hostId = state.assignments[key];
      const host = state.hosts.find(h=>h.id===hostId);
      if(host){
        html += `<td class="schedule-cell" data-key="${key}" data-slot="${slot.start}" data-date="${fmtDate(d)}"><div class="slot"><span class="pill draggable" draggable="true" data-host-id="${host.id}" style="border-color:${host.color}33;background:${host.color}1a"><i class="dot" style="background:${host.color}"></i>${host.name}</span></div></td>`;
      }else{
        html += `<td class="schedule-cell drop-zone" data-key="${key}" data-slot="${slot.start}" data-date="${fmtDate(d)}"><div class="slot"><span class="pill free"><i class="dot dot--free"></i>未安排</span></div></td>`;
      }
    }
    html += `</tr>`;
  }

  // 继续渲染后面 5 周（如有），复制列头日期依次+7天
  const weeks = Math.ceil(days.length/7);
  for(let w=1; w<weeks; w++){
    // 日期行
    html += '<tr class="date-row"><td class="time-col"></td>';
    const weekDays = days.slice(w*7, w*7+7);
    for(const d of weekDays){
      html += `<td class="date-cell">${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}</td>`;
    }
    html += '</tr>';

    for(const slot of slots){
      html += `<tr>`;
      html += `<td class="time-col">${slot.start}-${slot.end}</td>`;
      for(const d of weekDays){
        const key = `${fmtDate(d)}|${slot.start}`;
        const hostId = state.assignments[key];
        const host = state.hosts.find(h=>h.id===hostId);
        if(host){
          html += `<td class="schedule-cell" data-key="${key}" data-slot="${slot.start}" data-date="${fmtDate(d)}"><div class="slot"><span class="pill draggable" draggable="true" data-host-id="${host.id}" style="border-color:${host.color}33;background:${host.color}1a"><i class="dot" style="background:${host.color}"></i>${host.name}</span></div></td>`;
        }else{
          html += `<td class="schedule-cell drop-zone" data-key="${key}" data-slot="${slot.start}" data-date="${fmtDate(d)}"><div class="slot"><span class="pill free"><i class="dot dot--free"></i>未安排</span></div></td>`;
        }
      }
      html += `</tr>`;
    }
  }

  html += '</tbody></table>';
  calendarEl.innerHTML = html;
  
  // 初始化拖拽功能
  initDragAndDrop();
}

function renderStats(){
  // 统计每名主播：总小时、排班天数、休息天数
  const { first, last } = getMonthMeta(state.settings.monthStart);
  const days = [];
  for(let d=new Date(first); d<=last; d.setDate(d.getDate()+1)) days.push(fmtDate(d));
  const slots = buildTimeSlots();
  const perHost = new Map(state.hosts.map(h=>[h.id,{ hours:0, days:new Set() }]));


  for(const day of days){
    for(const slot of slots){
      const key = `${day}|${slot.start}`;
      const hid = state.assignments[key];
      if(!hid) continue;
      const h = perHost.get(hid);
      if(h) {
        h.hours += state.settings.shiftHours;
        h.days.add(day);
      }
    }
  }

  let html='';
  state.hosts.forEach(h=>{
    const st = perHost.get(h.id) || {hours:0, days:new Set()};
    const workDays = st.days.size;
    const offDays = days.length - workDays;
    html += `
      <div class="stat-item">
        <div class="left" style="display:flex;align-items:center;gap:8px">
          <span class="dot" style="background:${h.color}"></span>
          <strong>${h.name}</strong>
        </div>
        <div class="right" style="color:#64748b;font-size:12px;display:flex;gap:14px">
          <span>直播时长 <b style="color:#0f172a">${st.hours}</b> 小时</span>
          <span>直播天数 <b style="color:#0f172a">${workDays}</b></span>
          <span>休息天数 <b style="color:#0f172a">${offDays}</b></span>
        </div>
      </div>`;
  });
  statsListEl.innerHTML = html;
}

// 事件绑定
generateBtn.onclick = () => {
  readSettingsFromInputs();
  autoAssign();
  saveState();
  renderCalendar();
  renderStats();
};

clearBtn.onclick = () => {
  if(!confirm('确定清空本月排班吗？')) return;
  state.assignments = {};
  saveState();
  renderCalendar();
  renderStats();
};

exportExcelBtn.onclick = () => {
  const { first, last, title } = getMonthMeta(state.settings.monthStart);
  const slots = buildTimeSlots();
  const days = [];
  for(let d=new Date(first); d<=last; d.setDate(d.getDate()+1)){
    days.push(new Date(d));
  }
  
  // 构建Excel数据
  let csvContent = '\uFEFF'; // UTF-8 BOM
  csvContent += '主播排班表,' + title + '\n\n';
  
  // 表头：时间 + 日期
  csvContent += '时间,';
  days.forEach(d => {
    csvContent += `${d.getMonth()+1}/${d.getDate()},`;
  });
  csvContent += '\n';
  
  // 星期行
  csvContent += '星期,';
  days.forEach(d => {
    const weekdays = ['日','一','二','三','四','五','六'];
    csvContent += `周${weekdays[d.getDay()]},`;
  });
  csvContent += '\n';
  
  // 每个时间段一行
  slots.forEach(slot => {
    csvContent += `${slot.start}-${slot.end},`;
    days.forEach(d => {
      const key = `${fmtDate(d)}|${slot.start}`;
      const hostId = state.assignments[key];
      const host = state.hosts.find(h=>h.id===hostId);
      csvContent += (host ? host.name : '未安排') + ',';
    });
    csvContent += '\n';
  });
  
  // 统计信息
  csvContent += '\n统计信息\n';
  csvContent += '主播,直播时长(小时),直播天数,休息天数\n';
  state.hosts.forEach(h => {
    const st = calculateHostStats(h.id, days, slots);
    const workDays = st.days.size;
    const offDays = days.length - workDays;
    csvContent += `${h.name},${st.hours},${workDays},${offDays}\n`;
  });
  
  const blob = new Blob([csvContent], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `排班表_${title}.csv`; a.click();
  URL.revokeObjectURL(url);
};

function calculateHostStats(hostId, days, slots) {
  const perHost = { hours: 0, days: new Set() };
  for(const day of days){
    for(const slot of slots){
      const key = `${fmtDate(day)}|${slot.start}`;
      const hid = state.assignments[key];
      if(hid === hostId) {
        perHost.hours += state.settings.shiftHours;
        perHost.days.add(fmtDate(day));
      }
    }
  }
  return perHost;
}

// 拖拽功能实现
function initDragAndDrop() {
  let draggedHostId = null;
  let draggedKey = null;
  
  // 拖拽开始
  document.addEventListener('dragstart', (e) => {
    if (e.target.classList.contains('draggable')) {
      const cell = e.target.closest('.schedule-cell');
      if (cell && !cell.classList.contains('drop-zone')) {
        draggedHostId = e.target.dataset.hostId;
        draggedKey = cell.dataset.key;
        e.target.style.opacity = '0.5';
        e.dataTransfer.effectAllowed = 'move';
      } else {
        e.preventDefault();
      }
    }
  });
  
  // 拖拽结束
  document.addEventListener('dragend', (e) => {
    if (e.target.classList.contains('draggable')) {
      e.target.style.opacity = '1';
      document.querySelectorAll('.drag-over').forEach(el => {
        el.classList.remove('drag-over');
      });
      draggedHostId = null;
      draggedKey = null;
    }
  });
  
  // 拖拽在目标区域上
  document.addEventListener('dragover', (e) => {
    e.preventDefault();
    const cell = e.target.closest('.schedule-cell');
    if (cell && draggedHostId && draggedKey) {
      // 只允许拖到已有主播的位置（排除空位和自己）
      if (!cell.classList.contains('drop-zone') && cell.dataset.key !== draggedKey) {
        e.dataTransfer.dropEffect = 'move';
        cell.classList.add('drag-over');
      } else {
        e.dataTransfer.dropEffect = 'none';
        cell.classList.remove('drag-over');
      }
    }
  });
  
  // 拖拽离开目标区域
  document.addEventListener('dragleave', (e) => {
    const cell = e.target.closest('.schedule-cell');
    if (cell) {
      cell.classList.remove('drag-over');
    }
  });
  
  // 放置（交换位置）
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    const cell = e.target.closest('.schedule-cell');
    if (cell && draggedHostId && draggedKey) {
      const targetKey = cell.dataset.key;
      
      // 只允许拖到已有主播的位置（排除空位和自己）
      if (cell.classList.contains('drop-zone') || targetKey === draggedKey) {
        cell.classList.remove('drag-over');
        return;
      }
      
      const targetHostId = state.assignments[targetKey];
      if (!targetHostId) {
        cell.classList.remove('drag-over');
        return;
      }
      
      cell.classList.remove('drag-over');
      
      // 交换位置
      const draggedHost = state.hosts.find(h => h.id === draggedHostId);
      const targetHost = state.hosts.find(h => h.id === targetHostId);
      
      if (draggedHost && targetHost) {
        // 更新数据
        state.assignments[draggedKey] = targetHostId;
        state.assignments[targetKey] = draggedHostId;
        
        // 更新源位置UI
        const sourceCell = document.querySelector(`[data-key="${draggedKey}"]`);
        if (sourceCell) {
          const sourceSlot = sourceCell.querySelector('.slot');
          sourceSlot.innerHTML = `<span class="pill draggable" draggable="true" data-host-id="${targetHost.id}" style="border-color:${targetHost.color}33;background:${targetHost.color}1a"><i class="dot" style="background:${targetHost.color}"></i>${targetHost.name}</span>`;
        }
        
        // 更新目标位置UI
        const targetSlot = cell.querySelector('.slot');
        targetSlot.innerHTML = `<span class="pill draggable" draggable="true" data-host-id="${draggedHost.id}" style="border-color:${draggedHost.color}33;background:${draggedHost.color}1a"><i class="dot" style="background:${draggedHost.color}"></i>${draggedHost.name}</span>`;
        
        // 保存状态
        saveState();
        renderStats();
      }
      
      draggedHostId = null;
      draggedKey = null;
    }
  });
  
  // 右键菜单：添加/删除
  let contextMenu = null;
  
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const cell = e.target.closest('.schedule-cell');
    if (!cell) return;
    
    // 移除旧菜单
    if (contextMenu) {
      contextMenu.remove();
    }
    
    const key = cell.dataset.key;
    const hasHost = state.assignments[key];
    
    // 创建菜单
    contextMenu = document.createElement('div');
    contextMenu.className = 'context-menu';
    contextMenu.style.cssText = 'position:fixed;background:white;border:1px solid var(--border);border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:4px;min-width:150px;z-index:10000;';
    contextMenu.style.left = e.pageX + 'px';
    contextMenu.style.top = e.pageY + 'px';
    
    if (hasHost) {
      // 已有主播：显示删除和修改
      const host = state.hosts.find(h => h.id === hasHost);
      
      // 删除按钮
      const deleteBtn = document.createElement('div');
      deleteBtn.className = 'context-menu-item';
      deleteBtn.textContent = '删除';
      deleteBtn.style.cssText = 'padding:8px 12px;cursor:pointer;border-radius:4px;color:var(--danger);';
      deleteBtn.onmouseenter = () => deleteBtn.style.background = '#fee2e2';
      deleteBtn.onmouseleave = () => deleteBtn.style.background = 'transparent';
      deleteBtn.onclick = () => {
        delete state.assignments[key];
        cell.querySelector('.slot').innerHTML = '<span class="pill free"><i class="dot dot--free"></i>未安排</span>';
        cell.classList.add('drop-zone');
        contextMenu.remove();
        contextMenu = null;
        saveState();
        renderStats();
      };
      contextMenu.appendChild(deleteBtn);
      
      // 修改按钮
      const modifyBtn = document.createElement('div');
      modifyBtn.className = 'context-menu-item';
      modifyBtn.textContent = '修改主播';
      modifyBtn.style.cssText = 'padding:8px 12px;cursor:pointer;border-radius:4px;';
      modifyBtn.onmouseenter = () => modifyBtn.style.background = '#f1f5f9';
      modifyBtn.onmouseleave = () => modifyBtn.style.background = 'transparent';
      modifyBtn.onclick = () => {
        // 显示主播选择列表
        const hostList = document.createElement('div');
        hostList.style.cssText = 'position:fixed;background:white;border:1px solid var(--border);border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:8px;min-width:150px;z-index:10001;';
        hostList.style.left = e.pageX + 'px';
        hostList.style.top = (e.pageY + 40) + 'px';
        
        state.hosts.forEach(host => {
          const hostBtn = document.createElement('div');
          hostBtn.innerHTML = `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${host.color};margin-right:8px;border:1px solid rgba(0,0,0,0.1)"></span>${host.name}`;
          hostBtn.style.cssText = 'padding:8px 12px;cursor:pointer;border-radius:4px;display:flex;align-items:center;';
          hostBtn.onmouseenter = () => hostBtn.style.background = '#f1f5f9';
          hostBtn.onmouseleave = () => hostBtn.style.background = 'transparent';
          hostBtn.onclick = () => {
            state.assignments[key] = host.id;
            const slot = cell.querySelector('.slot');
            slot.innerHTML = `<span class="pill draggable" draggable="true" data-host-id="${host.id}" style="border-color:${host.color}33;background:${host.color}1a"><i class="dot" style="background:${host.color}"></i>${host.name}</span>`;
            cell.classList.remove('drop-zone');
            hostList.remove();
            if (contextMenu) {
              contextMenu.remove();
              contextMenu = null;
            }
            saveState();
            renderStats();
          };
          hostList.appendChild(hostBtn);
        });
        
        document.body.appendChild(hostList);
        contextMenu.remove();
        contextMenu = null;
      };
      contextMenu.appendChild(modifyBtn);
    } else {
      // 空位：显示添加选项
      state.hosts.forEach(host => {
        const addBtn = document.createElement('div');
        addBtn.className = 'context-menu-item';
        addBtn.innerHTML = `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${host.color};margin-right:8px;border:1px solid rgba(0,0,0,0.1)"></span>${host.name}`;
        addBtn.style.cssText = 'padding:8px 12px;cursor:pointer;border-radius:4px;display:flex;align-items:center;';
        addBtn.onmouseenter = () => addBtn.style.background = '#f1f5f9';
        addBtn.onmouseleave = () => addBtn.style.background = 'transparent';
        addBtn.onclick = () => {
          state.assignments[key] = host.id;
          const slot = cell.querySelector('.slot');
          slot.innerHTML = `<span class="pill draggable" draggable="true" data-host-id="${host.id}" style="border-color:${host.color}33;background:${host.color}1a"><i class="dot" style="background:${host.color}"></i>${host.name}</span>`;
          cell.classList.remove('drop-zone');
          contextMenu.remove();
          contextMenu = null;
          saveState();
          renderStats();
        };
        contextMenu.appendChild(addBtn);
      });
    }
    
    document.body.appendChild(contextMenu);
    
    // 点击其他地方关闭菜单
    const closeMenu = (evt) => {
      if (contextMenu && !contextMenu.contains(evt.target)) {
        contextMenu.remove();
        contextMenu = null;
        document.removeEventListener('click', closeMenu);
      }
    };
    setTimeout(() => document.addEventListener('click', closeMenu), 0);
  });
}

prevMonthBtn.onclick = () => {
  const d = new Date(state.settings.monthStart);
  const prev = new Date(d.getFullYear(), d.getMonth()-1, 1);
  state.settings.monthStart = fmtDate(prev);
  monthStartInput.value = state.settings.monthStart;
  renderCalendar();
  renderStats();
  saveState();
};
nextMonthBtn.onclick = () => {
  const d = new Date(state.settings.monthStart);
  const next = new Date(d.getFullYear(), d.getMonth()+1, 1);
  state.settings.monthStart = fmtDate(next);
  monthStartInput.value = state.settings.monthStart;
  renderCalendar();
  renderStats();
  saveState();
};

// 输入变更即保存
[startTimeInput,endTimeInput,shiftHoursInput,monthlyOffDaysInput,maxShiftsPerDayInput,monthStartInput]
  .forEach(el=> el.addEventListener('change',()=>{ readSettingsFromInputs(); saveState(); renderCalendar(); renderStats(); }));

// 初始渲染
syncInputsFromState();
renderHosts();
renderCalendar();
renderStats();


