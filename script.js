document.addEventListener('DOMContentLoaded', () => {
  let totalSeconds = 43200; // 기본 12:00:00 (초 단위 누적)
  let coins = 0; // 누적 코인
  let activeTab = 1; // 활성화된 게임 탭

  let state = {
    helper: true,
    guide: true,
    digital: true,
    hourHand: true,
    minHand: true,
    secHand: true
  };
  
  let draggingHand = null;
  let dragStartHours = 0;
  let dragStartMins = 0;
  let dragStartSecs = 0;
  let dragAccumulatedMins = 0;
  let dragAccumulatedHours = 0;
  const cx = 200, cy = 200, r = 160, rHelper = 190;
  
  const elements = {
    ticks: document.getElementById('ticks'),
    hourNums: document.getElementById('hour-numbers'),
    helperNums: document.getElementById('helper-numbers'),
    guides: document.getElementById('guide-lines'),
    digitalDisplay: document.getElementById('digital'),
    digitalHours: document.getElementById('digital-hours'),
    digitalMins: document.getElementById('digital-mins'),
    digitalSecs: document.getElementById('digital-secs'),
    svg: document.getElementById('clock-svg'),
    coinCount: document.getElementById('coin-count'),
    coinContainer: document.getElementById('coin-animation-container')
  };

  // ----------------------------------------------------
  // 0. 효과음 모듈 (Web Audio API)
  // ----------------------------------------------------
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function playTone(type) {
    // 오디오 컨텍스트가 비활성화되어 있는 경우 재개
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'success') {
      // 맑은 띵-똥! 상승 삼중음
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
      gainNode.gain.setValueAtTime(0.15, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'cook-done') {
      // 전자레인지 띵! (맑고 예쁜 고음 벨소리)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(987.77, now); // B5
      gainNode.gain.setValueAtTime(0.2, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (type === 'fail') {
      // 몬스터의 약올리는 낮은 웅~ 소리
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now); // A3
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.4);
      gainNode.gain.setValueAtTime(0.15, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'attack') {
      // 슝! 전기 충격/번개 공격 사운드
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.linearRampToValueAtTime(150, now + 0.3);
      gainNode.gain.setValueAtTime(0.2, now);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  // ----------------------------------------------------
  // 1. 코인 파티클 애니메이션
  // ----------------------------------------------------
  function awardCoins(count = 10, sourceElement = null) {
    // 스코어보드 애니메이션 효과
    const scoreboard = document.querySelector('.coin-scoreboard');
    
    // 코인 파티클 생성 위치
    let startX = window.innerWidth / 2;
    let startY = window.innerHeight / 2;
    
    if (sourceElement) {
      const rect = sourceElement.getBoundingClientRect();
      startX = rect.left + rect.width / 2;
      startY = rect.top + rect.height / 2;
    }

    for (let i = 0; i < count; i++) {
      const coin = document.createElement('div');
      coin.className = 'coin-particle';
      coin.textContent = '🪙';
      coin.style.left = startX + 'px';
      coin.style.top = startY + 'px';

      // 포물선 물리 효과를 위한 변수 세팅
      const angle = Math.random() * Math.PI * 2;
      const distance = 80 + Math.random() * 150;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance + 100; // 약간 아래로 떨어지게 유도
      const rot = 180 + Math.random() * 360;

      coin.style.setProperty('--dx', `${dx}px`);
      coin.style.setProperty('--dy', `${dy}px`);
      coin.style.setProperty('--rot', `${rot}deg`);

      elements.coinContainer.appendChild(coin);

      // 애니메이션 끝나면 제거
      coin.addEventListener('animationend', () => {
        coin.remove();
      });
    }

    // 코인 데이터 업데이트
    setTimeout(() => {
      coins += count;
      elements.coinCount.textContent = coins;
      scoreboard.classList.add('bump');
      setTimeout(() => scoreboard.classList.remove('bump'), 300);
    }, 600); // 흩날린 후 점수 누적되는 느낌 연출
  }

  // ----------------------------------------------------
  // 2. 시계 드로잉 및 업데이트
  // ----------------------------------------------------
  function buildClock() {
    // Tick marks
    for (let i = 0; i < 60; i++) {
      const angle = (i * 6 - 90) * Math.PI / 180;
      const len = i % 5 === 0 ? 12 : 6;
      const x1 = cx + (r + 5) * Math.cos(angle);
      const y1 = cy + (r + 5) * Math.sin(angle);
      const x2 = cx + (r + 5 - len) * Math.cos(angle);
      const y2 = cy + (r + 5 - len) * Math.sin(angle);
      
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1); line.setAttribute('y1', y1);
      line.setAttribute('x2', x2); line.setAttribute('y2', y2);
      line.setAttribute('stroke', i % 5 === 0 ? 'var(--hour-color)' : '#dcdde1');
      line.setAttribute('stroke-width', i % 5 === 0 ? '3' : '1.5');
      elements.ticks.appendChild(line);
    }

    // Hour numbers (1-12)
    for (let i = 1; i <= 12; i++) {
      const angle = (i * 30 - 90) * Math.PI / 180;
      const x = cx + (r - 24) * Math.cos(angle);
      const y = cy + (r - 24) * Math.sin(angle);
      
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', x); text.setAttribute('y', y + 8);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', 'var(--hour-color)');
      text.setAttribute('font-size', '22'); 
      text.setAttribute('font-weight', '900');
      text.textContent = i;
      elements.hourNums.appendChild(text);
    }

    // Helper numbers (1-60)
    for (let i = 1; i <= 60; i++) {
      const angle = (i * 6 - 90) * Math.PI / 180;
      const x = cx + rHelper * Math.cos(angle);
      const y = cy + rHelper * Math.sin(angle);
      
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', x); text.setAttribute('y', y + 4);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', '#feca57');
      text.setAttribute('font-size', '11'); 
      text.setAttribute('font-weight', '700');
      text.textContent = i;
      elements.helperNums.appendChild(text);
    }
  }

  function setHand(id, angle, length) {
    const x2 = cx + length * Math.sin(angle * Math.PI / 180);
    const y2 = cy - length * Math.cos(angle * Math.PI / 180);
    const el = document.getElementById(id);
    if(el) {
      el.setAttribute('x2', x2); 
      el.setAttribute('y2', y2);
    }
  }

  function updateClock() {
    let hours, mins, secs;
    let secAngle, minAngle, hourAngle;

    if (draggingHand === 'hour-hand-group') {
      // 시침 드래그 시: 분, 초 침은 시작 시점의 정수 위치로 완전히 고정
      hours = dragAccumulatedHours;
      mins = dragStartMins;
      secs = dragStartSecs;

      secAngle = secs * 6;
      minAngle = mins * 6;
      hourAngle = hours * 30; // 소수 시간에 따른 부드러운 시침 각도
      
      hours = Math.floor(hours);
    } else if (draggingHand === 'min-hand-group') {
      // 분침 드래그 시: 초침은 시작 시점 정수 초로 완벽 고정, 시침만 분 연동
      hours = dragStartHours;
      mins = dragAccumulatedMins;
      secs = dragStartSecs;

      secAngle = secs * 6;
      minAngle = mins * 6;
      hourAngle = hours * 30 + mins * 0.5; // 분침 각도에 비례한 시침 이동
      
      mins = Math.floor(mins);
    } else {
      // 일반 상태 또는 초침 드래그 시: 기존 totalSeconds 기반 계산
      let s = ((totalSeconds % 43200) + 43200) % 43200; // wrap 12h
      hours = Math.floor(s / 3600);
      mins = Math.floor((s % 3600) / 60);
      secs = s % 60;

      secAngle = secs * 6;
      minAngle = mins * 6 + secs * 0.1;
      hourAngle = hours * 30 + mins * 0.5;
    }

    // 60초/60분/12시간 범위 보정
    hours = ((Math.floor(hours) % 12) + 12) % 12;
    mins = ((Math.floor(mins) % 60) + 60) % 60;
    secs = ((Math.floor(secs) % 60) + 60) % 60;

    setHand('hour-hand', hourAngle, 65);
    setHand('min-hand', minAngle, 110);
    setHand('sec-hand', secAngle, 125);

    // Update guide lines
    elements.guides.innerHTML = '';
    if (state.guide) {
      const createGuide = (angle, color) => {
        const x2 = cx + rHelper * Math.sin(angle * Math.PI / 180);
        const y2 = cy - rHelper * Math.cos(angle * Math.PI / 180);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', cx); line.setAttribute('y1', cy);
        line.setAttribute('x2', x2); line.setAttribute('y2', y2);
        line.setAttribute('stroke', color); 
        line.setAttribute('stroke-width', '2');
        line.setAttribute('stroke-dasharray', '5 5');
        line.style.opacity = '0.5';
        elements.guides.appendChild(line);
      };

      if(state.hourHand) createGuide(hourAngle, 'var(--hour-color)');
      if(state.minHand) createGuide(minAngle, 'var(--min-color)');
      if(state.secHand) createGuide(secAngle, 'var(--sec-color)');
    }

    // Update Digital Display
    const hStr = String(hours === 0 ? 12 : hours).padStart(2, '0');
    const mStr = String(mins).padStart(2, '0');
    const sStr = String(Math.floor(secs)).padStart(2, '0');
    elements.digitalHours.textContent = hStr;
    elements.digitalMins.textContent = mStr;
    elements.digitalSecs.textContent = sStr;
  }

  window.adjustTime = function(seconds) {
    totalSeconds += seconds;
    updateClock();
  }

  window.resetClock = function() {
    totalSeconds = 43200; // 12:00:00
    updateClock();
    playTone('success');
  }

  // 표시 설정 토글 관리
  window.toggleState = function(key, btnElement, onLabel, offLabel) {
    state[key] = !state[key];
    const isOn = state[key];
    
    btnElement.textContent = isOn ? onLabel : offLabel;
    if(isOn) {
      btnElement.classList.remove('off');
    } else {
      btnElement.classList.add('off');
    }

    if (key === 'helper') {
      elements.helperNums.style.opacity = isOn ? '1' : '0';
    } else if (key === 'digital') {
      // 디지털 디스플레이 노출 여부 반영 (게임에서 강제 숨김 상태가 아닐 때만 작동)
      if (!elements.digitalDisplay.classList.contains('hidden-digital')) {
        elements.digitalDisplay.style.opacity = isOn ? '1' : '0';
      }
    } else if (key === 'hourHand') {
      document.getElementById('hour-hand-group').style.display = isOn ? 'block' : 'none';
    } else if (key === 'minHand') {
      document.getElementById('min-hand-group').style.display = isOn ? 'block' : 'none';
    } else if (key === 'secHand') {
      document.getElementById('sec-hand-group').style.display = isOn ? 'block' : 'none';
    }
    
    updateClock();
    syncHintButtons();
  }

  // ----------------------------------------------------
  // 3. 드래그 조작 및 트랜지션 해제(자석 효과용)
  // ----------------------------------------------------
  let lastAngle = null;

  // 힌트 마법용 누적 드래그 데이터
  let hintAccAngle = 0;
  let hintLastAngle = null;

  const handsList = ['hour-hand', 'min-hand', 'sec-hand'];

  ['hour-hand-group', 'min-hand-group', 'sec-hand-group'].forEach(handId => {
    const group = document.getElementById(handId);
    
    group.addEventListener('mousedown', (e) => {
      startDragHand(handId);
      e.preventDefault();
    });
    
    group.addEventListener('touchstart', (e) => {
      startDragHand(handId);
      e.preventDefault();
    }, {passive: false});
  });

  function startDragHand(handId) {
    draggingHand = handId;
    document.body.style.userSelect = 'none';
    lastAngle = null;
    hintLastAngle = null;

    // 드래그 시작 시점의 시, 분, 초를 정수로 박제!
    let s = ((totalSeconds % 43200) + 43200) % 43200;
    dragStartHours = Math.floor(s / 3600);
    dragStartMins = Math.floor((s % 3600) / 60);
    dragStartSecs = Math.round(s % 60);
    
    dragAccumulatedMins = (s % 3600) / 60; // 소수 분 시작값
    dragAccumulatedHours = s / 3600;      // 소수 시 시작값

    // 드래그 중 바늘이 마우스를 부드럽게 즉각 따라오도록 CSS Transition 비활성화
    handsList.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.transition = 'none';
    });
  }

  function handleMove(clientX, clientY) {
    if (!draggingHand) return;
    
    const rect = elements.svg.getBoundingClientRect();
    const scaleX = 400 / rect.width;
    const scaleY = 400 / rect.height;
    
    const x = (clientX - rect.left) * scaleX - cx;
    const y = (clientY - rect.top) * scaleY - cy;

    let angle = Math.atan2(x, -y) * 180 / Math.PI;
    if (angle < 0) angle += 360;

    if (lastAngle === null) {
      lastAngle = angle;
      return;
    }

    let diff = angle - lastAngle;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    lastAngle = angle;



    if (draggingHand === 'sec-hand-group') {
      totalSeconds += diff / 6;
    } else if (draggingHand === 'min-hand-group') {
      // 분침 드래그 시: 초침은 dragStartSecs로 철저히 고정!
      dragAccumulatedMins += diff / 6;
      
      while (dragAccumulatedMins >= 60) {
        dragAccumulatedMins -= 60;
        dragStartHours = (dragStartHours + 1) % 12;
      }
      while (dragAccumulatedMins < 0) {
        dragAccumulatedMins += 60;
        dragStartHours = (dragStartHours + 11) % 12;
      }
      
      totalSeconds = dragStartHours * 3600 + dragAccumulatedMins * 60 + dragStartSecs;
    } else if (draggingHand === 'hour-hand-group') {
      // 시침 드래그 시: 분침은 dragStartMins, 초침은 dragStartSecs로 철저히 고정!
      dragAccumulatedHours += diff / 30;
      
      while (dragAccumulatedHours >= 12) dragAccumulatedHours -= 12;
      while (dragAccumulatedHours < 0) dragAccumulatedHours += 12;
      
      totalSeconds = dragAccumulatedHours * 3600 + dragStartMins * 60 + dragStartSecs;
    }
    
    updateClock();
  }

  function endDrag() {
    if (draggingHand) {
      document.body.style.userSelect = '';
      
      let finalH, finalM, finalS;
      if (draggingHand === 'hour-hand-group') {
        finalH = Math.round(dragAccumulatedHours);
        finalM = dragStartMins;
        finalS = dragStartSecs;
      } else if (draggingHand === 'min-hand-group') {
        finalH = dragStartHours;
        finalM = Math.round(dragAccumulatedMins);
        finalS = dragStartSecs;
      } else {
        let s = ((totalSeconds % 43200) + 43200) % 43200;
        finalH = Math.floor(s / 3600);
        finalM = Math.floor((s % 3600) / 60);
        finalS = Math.round(s % 60);
      }

      finalH = (finalH + 12) % 12;
      totalSeconds = finalH * 3600 + finalM * 60 + finalS;

      draggingHand = null;
      lastAngle = null;

      // 정렬될 때는 부드럽게 튀어가도록 CSS Transition 원복
      handsList.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
      });

      updateClock();
    }
  }

  document.addEventListener('mousemove', (e) => handleMove(e.clientX, e.clientY));
  document.addEventListener('touchmove', (e) => handleMove(e.touches[0].clientX, e.touches[0].clientY), {passive: false});
  document.addEventListener('mouseup', endDrag);
  document.addEventListener('touchend', endDrag);

  // ----------------------------------------------------
  // 4. 게임 통합 시스템 (탭 스위칭)
  // ----------------------------------------------------
  window.switchGame = function(gameId) {
    activeTab = gameId;

    // 모든 탭 버튼 비활성화 -> 클릭한 것 활성화
    for (let i = 1; i <= 2; i++) {
      document.getElementById(`tab-btn-${i}`).classList.remove('active');
      document.getElementById(`game${i}-area`).classList.remove('active');
    }
    document.getElementById(`tab-btn-${gameId}`).classList.add('active');
    document.getElementById(`game${gameId}-area`).classList.add('active');

    // 탭 전환 시 디지털시계 노출 상태 복구
    restoreDigitalClock();

    // 탭별 초기 안내문구 설정
    if (gameId === 1) {
      if (mwState.gameActive) {
        hideDigitalClock();
      }
    } else if (gameId === 2) {
      if (challengeState.gameActive) {
        hideDigitalClock();
      }
    }
  }

  function hideDigitalClock() {
    elements.digitalDisplay.classList.add('hidden-digital');
  }

  function restoreDigitalClock() {
    elements.digitalDisplay.classList.remove('hidden-digital');
  }


  // ====================================================
  // 🎮 게임 1: 마법의 전자레인지 요리!
  // ====================================================
  let mwState = {
    gameActive: false,
    targetHour: 0,
    targetMin: 0,
    targetSec: 0
  };

  const mwElements = {
    food: document.getElementById('microwave-food'),
    window: document.querySelector('.microwave-window'),
    inHour: document.getElementById('mw-hour'),
    inMin: document.getElementById('mw-min'),
    inSec: document.getElementById('mw-sec'),
    btnStart: document.getElementById('btn-mw-start'),
    btnSubmit: document.getElementById('btn-mw-submit'),
    btnHint: document.getElementById('btn-mw-hint'),
    message: document.getElementById('mw-message')
  };

  window.startMicrowaveGame = function() {
    mwState.gameActive = true;

    // 임의의 정답 시각 생성
    mwState.targetHour = Math.floor(Math.random() * 12) + 1; // 1~12
    mwState.targetMin = Math.floor(Math.random() * 60);      // 0~59
    mwState.targetSec = Math.floor(Math.random() * 60);      // 0~59

    // 우측 시계에 해당 시각 세팅
    totalSeconds = mwState.targetHour * 3600 + mwState.targetMin * 60 + mwState.targetSec;
    updateClock();

    // 디지털 시계 화면 강제 숨김
    hideDigitalClock();

    // UI 상태 갱신
    mwElements.window.classList.add('cooking');
    mwElements.food.className = 'food-cooking';
    mwElements.food.innerHTML = '🍕'; // 빙글빙글 도는 피자
    mwElements.inHour.value = '';
    mwElements.inMin.value = '';
    mwElements.inSec.value = '';
    
    mwElements.btnSubmit.disabled = false;
    mwElements.btnHint.style.display = 'inline-block';
    
    mwElements.message.innerHTML = '👾 "전자레인지 시계가 고장났다! 바늘을 보고 시, 분, 초를 맞춰봐!"';

    // 힌트 가이드 강제 OFF (학습용)
    if (state.guide) {
      const btnGuide = document.getElementById('btn-toggle-guide');
      toggleState('guide', btnGuide, '점선 ON', '점선 OFF');
    }
  }

  window.submitMicrowaveGame = function() {
    if (!mwState.gameActive) return;

    const inputH = parseInt(mwElements.inHour.value) || 0;
    const inputM = parseInt(mwElements.inMin.value) || 0;
    const inputS = parseInt(mwElements.inSec.value) || 0;

    // 12시간제 비교
    const targetHNormalized = mwState.targetHour === 12 ? 12 : mwState.targetHour % 12;
    const inputHNormalized = inputH === 12 ? 12 : inputH % 12;

    if (targetHNormalized === inputHNormalized && mwState.targetMin === inputM && mwState.targetSec === inputS) {
      // 성공 연출
      mwState.gameActive = false;
      playTone('cook-done');

      mwElements.window.classList.remove('cooking');
      mwElements.food.className = 'food-done';
      mwElements.food.innerHTML = '🍕🍕😋'; // 노릇하게 완성된 요리

      mwElements.btnSubmit.disabled = true;
      mwElements.btnHint.style.display = 'none';

      // 디지털 시계 복구
      restoreDigitalClock();
      
      mwElements.message.innerHTML = '🎉 **띵! 요리 완료!** 피자가 아주 알맞게 구워졌습니다! (+10 Coin)';
      awardCoins(10, mwElements.window);
    } else {
      // 실패 연출
      playTone('fail');
      mwElements.message.innerHTML = '👾 "크크크, 시간 입력이 틀렸어! 피자가 까맣게 타버릴걸?"';
    }
  }

  window.toggleMicrowaveHint = function() {
    const btnGuide = document.getElementById('btn-toggle-guide');
    toggleState('guide', btnGuide, '점선 ON', '점선 OFF');
  }


  // ====================================================
  // 🕹️ 게임 2: 타임 챌린지: 직접 시계를 돌려라!
  // ====================================================
  let challengeState = {
    gameActive: false,
    targetHour: 0,
    targetMin: 0,
    targetSec: 0
  };

  const chalElements = {
    bubble: document.getElementById('drone-bubble-text'),
    drone: document.querySelector('.mini-drone-icon'),
    btnStart: document.getElementById('btn-challenge-start'),
    btnSubmit: document.getElementById('btn-challenge-submit'),
    chest: document.getElementById('treasure-chest'),
    chestStatus: document.getElementById('chest-status')
  };

  window.startChallengeGame = function() {
    challengeState.gameActive = true;

    // 미션 시각 생성 (각도를 감안하여 분 단위는 5분 단위, 초는 10초 단위 등으로 주면 난이도가 적당하나, 공부를 위해 분은 1분 단위, 초는 5초 단위로 설정)
    challengeState.targetHour = Math.floor(Math.random() * 12) + 1;
    challengeState.targetMin = Math.floor(Math.random() * 60);
    challengeState.targetSec = Math.floor(Math.random() * 12) * 5; // 0, 5, 10, ... 55초

    // 우측 시계를 12시 정각(초기 상태)으로 세팅
    totalSeconds = 43200; // 12시 00분 00초
    updateClock();

    // 디지털 시계 화면 강제 숨김
    hideDigitalClock();

    // UI 복구
    chalElements.drone.classList.remove('flyaway');
    chalElements.chest.className = 'chest-closed';
    chalElements.chest.innerHTML = '🎁';
    chalElements.chestStatus.textContent = '상자가 굳게 잠겨있습니다.';

    chalElements.bubble.innerHTML = `🚁 "미션 발동! 시계 바늘을 돌려 <br><strong>${challengeState.targetHour}시 ${challengeState.targetMin}분 ${challengeState.targetSec}초</strong>를 정확히 맞춰봐!"`;

    chalElements.btnSubmit.disabled = false;
  }

  window.submitChallengeGame = function() {
    if (!challengeState.gameActive) return;

    let s = ((totalSeconds % 43200) + 43200) % 43200;
    let currentH = Math.floor(s / 3600);
    let currentM = Math.floor((s % 3600) / 60);
    let currentS = Math.round(s % 60);

    if (currentH === 0) currentH = 12;
    if (currentS === 60) {
      currentS = 0;
      currentM += 1;
      if (currentM === 60) {
        currentM = 0;
        currentH = (currentH % 12) + 1;
      }
    }

    const targetHNormalized = challengeState.targetHour === 12 ? 12 : challengeState.targetHour % 12;
    const currentHNormalized = currentH === 12 ? 12 : currentH % 12;

    if (targetHNormalized === currentHNormalized && challengeState.targetMin === currentM && challengeState.targetSec === currentS) {
      // 미션 성공
      challengeState.gameActive = false;
      playTone('success');

      // 드론 발사 애니메이션
      chalElements.drone.classList.add('flyaway');
      
      // 보물상자 열림
      chalElements.chest.className = 'chest-open open';
      chalElements.chest.innerHTML = '💎👑💰';
      chalElements.chestStatus.textContent = '보물상자가 열렸습니다! 황금 코인 터짐!';

      // 디지털 표시 복원
      restoreDigitalClock();

      chalElements.bubble.innerHTML = `🎉 "완벽해! 드론이 착륙 시각 신호를 받고 멋지게 비행하여 보물 상자를 찾아냈어!"`;
      chalElements.btnSubmit.disabled = true;

      // 대량 코인 획득 (+20 Coin)
      awardCoins(20, chalElements.chest);
    } else {
      // 미션 실패
      playTone('fail');
      chalElements.chest.className = 'chest-closed shake';
      setTimeout(() => chalElements.chest.className = 'chest-closed', 600);
      
      chalElements.bubble.innerHTML = `❌ "아직 시각이 맞지 않아! <br>현재는 <strong>${currentH}시 ${currentM}분 ${currentS}초</strong>야. 다시 돌려봐!"`;
    }
  }
  
  // ----------------------------------------------------
  // 5. 설정 톱니바퀴 드롭다운 및 외부 클릭 처리
  // ----------------------------------------------------
  window.toggleSettingsMenu = function() {
    const dropdown = document.getElementById('settings-dropdown');
    if (dropdown) {
      dropdown.classList.toggle('active');
    }
  }

  document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('settings-dropdown');
    const gearBtn = document.getElementById('settings-gear-btn');
    if (dropdown && gearBtn && !dropdown.contains(e.target) && !gearBtn.contains(e.target)) {
      dropdown.classList.remove('active');
    }
  });

  // Initialize Clock
  buildClock();
  updateClock();
});
