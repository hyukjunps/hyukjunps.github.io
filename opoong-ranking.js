const RANK_API = "https://opoong-gohome-ranking.koreanpoongsanhighschool.chatgpt.site";
const RANK_TOKEN_KEY = "opoong_rank_token";
const RANK_JOINED_KEY = "opoong_rank_joined";
const RANK_PENDING = "opoong_rank_pending:";
const rankNumber = new Intl.NumberFormat("ko-KR");
let rankBoardRequest = 0;
let rankQueueRunning = false;
let rankProfileBusy = false;

function rankToken(create = false) {
  let token = localStorage.getItem(RANK_TOKEN_KEY);
  if (token || !create) return token;
  token = Array.from(crypto.getRandomValues(new Uint8Array(32)), v => v.toString(16).padStart(2, "0")).join("");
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
  const box = $("#rankIdentity");
  $("#rankSignup").hidden = Boolean(player);
  box.hidden = !player;
  if (!player) return;
  $("#rankNickname").textContent = player.nickname;
  $("#rankMyCount").textContent = rankNumber.format(player.count) + "번 · 랭킹 기록";
  if (reveal) {
    box.classList.add("reveal");
    $("#rankNickname").tabIndex = -1;
    $("#rankNickname").focus({preventScroll: true});
  }
}

async function refreshRankBoard() {
  const request = ++rankBoardRequest;
  const board = $("#rankBoard");
  const refresh = $("#rankRefresh");
  refresh.disabled = true;
  try {
    const {rankings} = await rankRequest("rankings");
    if (request !== rankBoardRequest) return;
    const rows = rankings.slice(0, 20).map((record, index) => {
      const item = document.createElement("li");
      for (const [tag, text] of [["span", index + 1], ["span", record.nickname], ["strong", rankNumber.format(record.count) + "번"]]) {
        const cell = document.createElement(tag);
        cell.textContent = text;
        item.append(cell);
      }
      return item;
    });
    board.replaceChildren(...rows);
    rankStatus(rows.length ? "" : "아직 순위에 오른 기록이 없어요.");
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
    renderRankPlayer(player);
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
  localStorage.removeItem(RANK_JOINED_KEY);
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
  button.textContent = "뽑는 중…";
  try {
    const {player} = await rankRequest("join", {token: rankToken(true), version: 1});
    localStorage.setItem(RANK_JOINED_KEY, "1");
    renderRankPlayer(player, true);
    refreshRankBoard();
  } catch {
    rankStatus("닉네임 뽑기를 완료하지 못했어요. 다시 시도해 주세요.");
  } finally {
    rankProfileBusy = false;
    button.disabled = !$("#rankConsent").checked;
    button.textContent = "뽑고 참여하기";
  }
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
  }
}

function queueGoHomeRankingClick() {
  if (rankProfileBusy || !readOpoongPreference(RANK_JOINED_KEY)) return;
  try {
    localStorage.setItem(RANK_PENDING + crypto.randomUUID(), "1");
    flushRankQueue();
  } catch {
    rankStatus("이 기기에서 랭킹 기록을 저장할 수 없어요.");
  }
}

async function flushRankQueue() {
  if (rankQueueRunning || rankProfileBusy || !readOpoongPreference(RANK_JOINED_KEY)) return;
  rankQueueRunning = true;
  let submitted = false;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  try {
    const token = rankToken();
    while (!rankProfileBusy && readOpoongPreference(RANK_JOINED_KEY)) {
      const [key] = rankPendingEvents();
      if (!key) break;
      try {
        const {player} = await rankRequest("click", {token, event: key.slice(RANK_PENDING.length)});
        localStorage.removeItem(key);
        if (readOpoongPreference(RANK_JOINED_KEY)) renderRankPlayer(player);
        submitted = true;
      } catch (error) {
        if (error.status === 404) {
          clearRankParticipation();
          rankStatus("랭킹 참여가 끝났어요. 다시 참여하면 같은 닉네임으로 시작해요.");
        } else if (error.status !== 429) {
          rankStatus("아직 반영되지 않은 기록이 있어요. 새로고침하면 다시 연결해요.");
        }
        if (error.status !== 429) return;
      }
      await wait(180);
    }
    if (submitted && !rankProfileBusy) refreshRankBoard();
  } finally {
    rankQueueRunning = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("#rankConsent").addEventListener("change", event => {
    if (!rankProfileBusy) $("#rankJoin").disabled = !event.target.checked;
  });
  $("#rankJoin").addEventListener("click", joinGoHomeRanking);
  $("#rankLeave").addEventListener("click", leaveGoHomeRanking);
  $("#rankRefresh").addEventListener("click", loadGoHomeRanking);
  window.addEventListener("online", () => {
    if ($("#view-gohome").classList.contains("active")) loadGoHomeRanking();
  });
  window.addEventListener("storage", event => {
    if (event.key !== RANK_JOINED_KEY || !$("#view-gohome").classList.contains("active")) return;
    if (event.newValue) loadGoHomeRanking();
    else renderRankPlayer(null);
  });
});
