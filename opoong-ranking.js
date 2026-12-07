const RANK_API = "https://opoong-gohome-ranking.koreanpoongsanhighschool.chatgpt.site";
const RANK_TOKEN_KEY = "opoong_rank_token";
const RANK_JOINED_KEY = "opoong_rank_joined";
const RANK_PENDING = "opoong_rank_pending:";
const RANK_HISTORY_PENDING_KEY = "opoong_rank_history_pending";
const RANK_HISTORY_VERSION = 2;
const rankNumber = new Intl.NumberFormat("ko-KR");
let rankBoardRequest = 0;
let rankQueueRunning = false;
let rankProfileBusy = false;
let rankPlayer = null;
let rankFlushTimer;
let tapButtonAnimation;
let tapRandomStep = 0;

function rankToken(create = false) {
  let token = localStorage.getItem(RANK_TOKEN_KEY);
  if (token || !create) return token;
  token = "v2." + Array.from(crypto.getRandomValues(new Uint8Array(32)), v => v.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(RANK_TOKEN_KEY, token);
  return token;
}

async function rankRequest(action, payload) {
  const options = {signal: AbortSignal.timeout(7000)};
  if (payload) {
    options.method = "POST";
    options.headers = {"Content-Type": "application/json"};
    options.body = JSON.stringify(payload);
  }
  const response = await fetch(RANK_API + "/v1/" + action, options);
  if (!response.ok) throw Object.assign(new Error("Ranking unavailable"), {status: response.status});
  return response.json();
}

function rankStatus(text) {
  $("#rankStatus").textContent = text;
}

function renderRankPlayer(player, reveal = false) {
  rankPlayer = player;
  const box = $("#rankIdentity");
  $("#rankSignup").hidden = Boolean(player);
  box.hidden = !player;
  if (!player) return;
  if (player.historyIncluded) localStorage.removeItem(RANK_HISTORY_PENDING_KEY);
  $("#rankNickname").textContent = player.nickname;
  renderRankPending();
  if (reveal) {
    box.classList.add("reveal");
    $("#rankNickname").tabIndex = -1;
    $("#rankNickname").focus({preventScroll: true});
  }
}

function renderRankBoard(rankings) {
  const rows = rankings.slice(0, 20).map((record, index) => {
    const item = document.createElement("li");
    for (const [tag, text] of [["span", index + 1], ["span", record.nickname], ["strong", rankNumber.format(record.count) + "번"]]) {
      const cell = document.createElement(tag);
      cell.textContent = text;
      item.append(cell);
    }
    return item;
  });
  $("#rankBoard").replaceChildren(...rows);
  rankStatus(rows.length ? "" : "아직 순위에 오른 기록이 없어요.");
}

async function refreshRankBoard() {
  const request = ++rankBoardRequest;
  const refresh = $("#rankRefresh");
  refresh.disabled = true;
  try {
    const {rankings} = await rankRequest("rankings");
    if (request === rankBoardRequest) renderRankBoard(rankings);
  } catch {
    if (request === rankBoardRequest) rankStatus("랭킹을 불러오지 못했어요. 새로고침해 주세요.");
  } finally {
    if (request === rankBoardRequest) refresh.disabled = false;
  }
}

async function loadGoHomeRanking() {
  refreshRankBoard();
  if (!readOpoongPreference(RANK_JOINED_KEY) || rankProfileBusy) return;
  try {
    const {player} = await rankRequest("me", {token: rankToken()});
    if (!readOpoongPreference(RANK_JOINED_KEY) || rankProfileBusy) return;
    if (!rankPlayer || !player || player.count > rankPlayer.count ||
        (player.count === rankPlayer.count && (player.historyIncluded || !rankPlayer.historyIncluded))) {
      renderRankPlayer(player);
    }
    if (player) flushRankQueue();
    else clearRankParticipation();
  } catch {
    rankStatus("내 랭킹 기록에 연결할 수 없어요. 새로고침해 주세요.");
  }
}

function rankPendingEvents() {
  return Object.keys(localStorage).filter(key => key.startsWith(RANK_PENDING));
}

function clearRankParticipation() {
  clearTimeout(rankFlushTimer);
  localStorage.removeItem(RANK_JOINED_KEY);
  localStorage.removeItem(RANK_HISTORY_PENDING_KEY);
  rankPendingEvents().forEach(key => localStorage.removeItem(key));
  renderRankPlayer(null);
  $("#rankConsent").checked = false;
  $("#rankJoin").disabled = true;
}

async function joinGoHomeRanking() {
  if (!$("#rankConsent").checked || rankProfileBusy) return;
  rankProfileBusy = true;
  const button = $("#rankJoin");
  button.disabled = true;
  const draw = $("#rankSignup");
  button.textContent = "카드를 여는 중…";
  draw.classList.add("drawing");
  try {
    const [result] = await Promise.all([
      rankRequest("join", {token: rankToken(true), version: 1}),
      new Promise(resolve => setTimeout(resolve, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 740))
    ]);
    const {player} = result;
    if (!player.historyIncluded) localStorage.setItem(RANK_HISTORY_PENDING_KEY, "1");
    localStorage.setItem(RANK_JOINED_KEY, "1");
    renderRankPlayer(player, true);
    refreshRankBoard();
  } catch {
    rankStatus("닉네임 뽑기를 완료하지 못했어요. 다시 시도해 주세요.");
  } finally {
    rankProfileBusy = false;
    button.disabled = !$("#rankConsent").checked;
    button.textContent = "뽑고 참여하기";
    draw.classList.remove("drawing");
    if (readOpoongPreference(RANK_HISTORY_PENDING_KEY)) scheduleRankFlush(0);
  }
}

function includeGoHomeHistory() {
  if (!rankPlayer || rankPlayer.historyIncluded || rankProfileBusy) return;
  localStorage.setItem(RANK_HISTORY_PENDING_KEY, "1");
  renderRankPending();
  scheduleRankFlush(0);
}

async function leaveGoHomeRanking() {
  if (rankProfileBusy || !confirm("공개 랭킹 기록을 삭제할까요? 이 기기의 누적 횟수는 유지돼요.")) return;
  rankProfileBusy = true;
  $("#rankLeave").disabled = true;
  try {
    await rankRequest("leave", {token: rankToken()});
    clearRankParticipation();
    refreshRankBoard();
  } catch {
    rankStatus("기록 삭제를 완료하지 못했어요. 다시 시도해 주세요.");
  } finally {
    rankProfileBusy = false;
    $("#rankLeave").disabled = false;
    scheduleRankFlush(0);
  }
}

function playGoHomeTap(event) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const button = $("#goHomePressBtn");
  const effects = $("#goHomeEffects");
  if (event?.detail) {
    const rect = effects.getBoundingClientRect();
    button.style.setProperty("--tap-x", `${event.clientX - rect.left}px`);
    button.style.setProperty("--tap-y", `${event.clientY - rect.top}px`);
  } else {
    button.style.setProperty("--tap-x", "50%");
    button.style.setProperty("--tap-y", "50%");
  }
  tapButtonAnimation?.cancel();
  tapButtonAnimation = button.animate([{transform:"scale(.97)"}, {transform:"scale(1.015)"}, {transform:"scale(1)"}], {duration:270, easing:"ease-out"});
  const pop = document.createElement("span");
  pop.textContent = "+1";
  pop.style.setProperty("--pop-x", button.style.getPropertyValue("--tap-x"));
  pop.style.setProperty("--pop-y", button.style.getPropertyValue("--tap-y"));
  pop.style.setProperty("--pop-slide", `${(tapRandomStep++ % 5 - 2) * 13}px`);
  effects.append(pop);
  pop.addEventListener("animationend", () => pop.remove(), {once:true});
  if (effects.childElementCount > 16) effects.firstElementChild.remove();
}

function renderRankPending() {
  if (!rankPlayer) return;
  const pending = rankPendingEvents().length;
  $("#rankMyCount").textContent = rankNumber.format(rankPlayer.count + pending) + "번 · 랭킹 기록";
  const includingHistory = !rankPlayer.historyIncluded && readOpoongPreference(RANK_HISTORY_PENDING_KEY);
  $("#rankHistory").hidden = Boolean(rankPlayer.historyIncluded || includingHistory);
  $("#rankSyncLabel").textContent = includingHistory ? "이 기기의 누적 기록을 랭킹에 반영 중이에요."
    : pending ? `공개 순위에 반영 중 (${rankNumber.format(pending)}번)` : "";
}

function scheduleRankFlush(delay) {
  if (rankQueueRunning || rankProfileBusy) return;
  clearTimeout(rankFlushTimer);
  rankFlushTimer = setTimeout(flushRankQueue, delay);
}

function queueGoHomeRankingClick() {
  if (!readOpoongPreference(RANK_JOINED_KEY)) return;
  try {
    const firstPending = !rankPendingEvents().length;
    localStorage.setItem(RANK_PENDING + crypto.randomUUID(), "1");
    renderRankPending();
    if (firstPending) scheduleRankFlush(80);
  } catch {
    rankStatus("이 기기에서 랭킹 기록을 저장할 수 없어요.");
  }
}

async function syncRankQueue() {
  const token = rankToken();
  while (!rankProfileBusy && readOpoongPreference(RANK_JOINED_KEY)) {
    const keys = rankPendingEvents().slice(0, 24);
    const includeHistory = !keys.length && readOpoongPreference(RANK_HISTORY_PENDING_KEY);
    if (!keys.length && !includeHistory) break;
    // Send queued clicks first so the device total and the ranked score overlap exactly once.
    const {player, rankings} = includeHistory
      ? await rankRequest("history", {token, version: RANK_HISTORY_VERSION, count: getGoHomeCount()})
      : await rankRequest("clicks", {token, events:keys.map(key => key.slice(RANK_PENDING.length))});
    keys.forEach(key => localStorage.removeItem(key));
    if (!readOpoongPreference(RANK_JOINED_KEY) || rankProfileBusy) break;
    renderRankPlayer(player);
    rankBoardRequest++;
    $("#rankRefresh").disabled = false;
    renderRankBoard(rankings);
  }
}

async function flushRankQueue() {
  if (rankQueueRunning || rankProfileBusy || !readOpoongPreference(RANK_JOINED_KEY)) return;
  rankQueueRunning = true;
  let retryAfter = 0;
  try {
    // Coordinate tabs so a click made during a history request is sent after the import.
    if (navigator.locks) await navigator.locks.request(RANK_PENDING, syncRankQueue);
    else await syncRankQueue();
  } catch (error) {
    if (!readOpoongPreference(RANK_JOINED_KEY) || rankProfileBusy) return;
    if (error.status === 404) {
      clearRankParticipation();
      rankStatus("랭킹 참여가 끝났어요. 다시 참여하면 같은 닉네임으로 시작해요.");
    } else if (error.status === 429) {
      rankStatus("누른 횟수를 순서대로 반영하고 있어요.");
      retryAfter = 5000;
    } else {
      rankStatus("아직 반영되지 않은 기록이 있어요. 새로고침하면 다시 연결해요.");
      if (navigator.onLine) retryAfter = 12000;
    }
  } finally {
    rankQueueRunning = false;
    if (retryAfter) scheduleRankFlush(retryAfter);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("#rankConsent").addEventListener("change", event => {
    if (!rankProfileBusy) $("#rankJoin").disabled = !event.target.checked;
  });
  $("#rankJoin").addEventListener("click", joinGoHomeRanking);
  $("#rankLeave").addEventListener("click", leaveGoHomeRanking);
  $("#rankIncludeHistory").addEventListener("click", includeGoHomeHistory);
  $("#rankRefresh").addEventListener("click", loadGoHomeRanking);
  window.addEventListener("online", () => {
    if ($("#view-gohome").classList.contains("active")) loadGoHomeRanking();
  });
  window.addEventListener("storage", event => {
    if (!$("#view-gohome").classList.contains("active")) return;
    if (event.key?.startsWith(RANK_PENDING)) {
      if (event.newValue) scheduleRankFlush(80);
      return;
    }
    if (event.key === RANK_HISTORY_PENDING_KEY) {
      if (event.newValue) {
        renderRankPending();
        scheduleRankFlush(0);
      } else if (readOpoongPreference(RANK_JOINED_KEY)) {
        loadGoHomeRanking();
      }
      return;
    }
    if (event.key !== RANK_JOINED_KEY) return;
    if (event.newValue) loadGoHomeRanking();
    else renderRankPlayer(null);
  });
});
