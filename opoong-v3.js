/* O.Poong 3.0 dashboard, exam timetable and calculator. */

const OPOONG_GRADE_KEY = "opoong_grade_v1";
const OPOONG_RELEASE_KEY = "opoong_release_seen_3_0_ranking";
const EXAM_PERIODS = ["09:10–10:00", "10:10–11:00", "11:10–12:00"];
// 풍산고등학교 2026학년도 2학기 기말고사 시간표.
const EXAM_DAYS = [
  {
    date: "2026-12-07", label: "12월 7일(월)",
    subjects: {
      1: [["통합사회2 (41)"], [], ["한국사2 (37)"]],
      2: [["화법과 언어 (13)"], [], ["확률과 통계 (19)"]]
    }
  },
  {
    date: "2026-12-08", label: "12월 8일(화)",
    subjects: {
      1: [["통합과학2 (54)"], [], ["공통국어2 (11)"]],
      2: [["역학과 에너지 (61)", "물질과 에너지 (63)", "세포와 물질대사 (65)", "세계사 (39)", "윤리와 사상 (45)"],
          [], ["물리학 (57)", "화학 (58)", "생명과학 (59)", "법과 사회 (43)"]]
    }
  },
  {
    date: "2026-12-09", label: "12월 9일(수)",
    subjects: {
      1: [["공통수학2 (17)"], [], ["정보 (84)"]],
      2: [["화학실험 (69)", "물리학실험 (70)", "생명과학실험 (71)", "국제관계의 이해 (47)"],
          [], ["수학과제 탐구 (22)", "미적분Ⅱ (21)"]]
    }
  },
  {
    date: "2026-12-10", label: "12월 10일(목)",
    subjects: {
      1: [["공통영어2 (28)"], [], ["과학탐구실험2 (56)"]],
      2: [["영어Ⅱ (30)"], [], ["영어 발표와 토론 (32)"]]
    }
  }
];
const EXAM_EXCLUSIONS = {1: "체육2", 2: "미술, 스포츠 과학"};
let opoongGrade = "";

function readOpoongPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function saveOpoongPreference(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

function getOpoongGrade() {
  return opoongGrade;
}

function setOpoongGrade(grade) {
  opoongGrade = ["1", "2", "3"].includes(grade) ? grade : "";
  saveOpoongPreference(OPOONG_GRADE_KEY, opoongGrade);
  $("#examGrade").value = opoongGrade;
  renderOpoongExam();
  homeRenderTodayTimetable();
}

function opoongKoreaDate(now = new Date()) {
  return new Date(now.getTime() + 9 * 60 * 60000).toISOString().slice(0, 10);
}

function opoongExamDay(now = new Date()) {
  return EXAM_DAYS.find(day => day.date === opoongKoreaDate(now));
}

function setOpoongTimetable(mode, updateUrl = false) {
  const exam = mode === "exam";
  $("#regularTimetable").hidden = exam;
  $("#examTimetable").hidden = !exam;
  $("#regularTimetableButton").setAttribute("aria-pressed", String(!exam));
  $("#examTimetableButton").setAttribute("aria-pressed", String(exam));
  if (exam) renderOpoongExam();
  if (updateUrl) history.replaceState(null, "", exam ? pageUrl("exam") : pageUrl("timetable") + "&mode=regular");
}

function renderOpoongExam() {
  const grade = getOpoongGrade();
  const grid = $("#examGrid");
  if (!EXAM_EXCLUSIONS[grade]) {
    grid.innerHTML = grade === "3"
      ? '<p class="v3Empty">이 시험 시간표는 1·2학년용이에요. 3학년 시간표는 학교 안내를 확인해 주세요.</p>'
      : '<p class="v3Empty">학년을 선택하면 교시별 시험 과목이 표시돼요.</p>';
    return;
  }

  const today = opoongKoreaDate();
  const tables = EXAM_DAYS.map(day => {
    const rows = day.subjects[grade].map((subjects, index) => `
      <tr><th scope="row">${index + 1}교시 <span>${EXAM_PERIODS[index]}</span></th>
      <td>${subjects.length ? `<ul>${subjects.map(subject => `<li>${subject}</li>`).join("")}</ul>` : '<span class="examNoSubject">—</span><span class="v3SrOnly">시험 과목 없음</span>'}</td></tr>`).join("");
    return `<table class="examTable">
      <caption>${day.label}${day.date === today ? '<span class="examToday">오늘</span>' : ""}</caption>
      <thead><tr><th scope="col">교시 · 시간</th><th scope="col">${grade}학년 과목</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }).join("");
  grid.innerHTML = `<div class="examTables">${tables}</div>
    <p class="v3FinePrint">괄호 안 숫자는 과목코드예요. 제외 교과목은 ${EXAM_EXCLUSIONS[grade]}이에요.</p>`;
}

function renderOpoongExamPreview() {
  const today = opoongKoreaDate();
  $("#homeExamShortcut").hidden = today < "2026-12-06" || today > EXAM_DAYS.at(-1).date;
  const day = opoongExamDay();
  if (!day) return false;

  const grade = getOpoongGrade();
  const subjects = day.subjects[grade];
  $("#homeTTTitle").textContent = "오늘의 시험 시간표";
  $("#homeTTDay").textContent = grade ? `${grade}학년` : day.label;
  $("#homeTTAction").textContent = grade ? "시험 시간표 전체 보기" : "학년 선택하고 보기";
  if (!subjects) {
    $("#homeTTBody").innerHTML = grade === "3"
      ? '<p class="homeWidgetEmpty">3학년 시험 과목은 학교 안내에서 확인해 주세요.</p>'
      : '<p class="homeWidgetEmpty">학년을 선택하면 오늘 시험 과목이 표시돼요.</p>';
    return true;
  }
  $("#homeTTBody").innerHTML = `<ol class="homeTimetableList homeExamList">${subjects.map((items, index) => {
    if (!items.length) return "";
    const names = items.map(item => item.split(" (")[0]).join(" · ");
    return `<li><span class="homePeriod">${index + 1}교시</span><div><strong>${escapeHtml(names)}</strong><small>${EXAM_PERIODS[index]}</small></div></li>`;
  }).join("")}</ol>`;
  return true;
}

function openReleaseIntro(manual = false) {
  const dialog = $("#releaseDialog");
  if (dialog.open || (!manual && readOpoongPreference(OPOONG_RELEASE_KEY))) return;
  dialog.showModal();
  saveOpoongPreference(OPOONG_RELEASE_KEY, "1");
}

function openOpoongReleasePage(view) {
  $("#releaseDialog").close();
  go(view);
  $("#main").focus({preventScroll: true});
}

function initOpoongRelease() {
  if (!$("#view-home").classList.contains("active") || readOpoongPreference(OPOONG_RELEASE_KEY)) return;
  const observer = new MutationObserver(maybeOpen);
  function maybeOpen() {
    if (document.body.classList.contains("setup-pending") || $("#firstSetupBack").style.display === "flex") return;
    observer.disconnect();
    if ($("#view-home").classList.contains("active")) openReleaseIntro();
  }
  observer.observe(document.body, {attributes: true, attributeFilter: ["class"]});
  observer.observe($("#firstSetupBack"), {attributes: true, attributeFilter: ["style"]});
  maybeOpen();
}

/*
 * Byte count adapted from https://github.com/hjh010501/neis-counter
 * Copyright (c) 2018 kidevelop
 * MIT License
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const NEIS_SINGLE_BYTE_SYMBOLS = /[∞∑∏∫√∂∆πθΩαβγδεζηλμνξοπρστυφχψω·‘’“”]/;
const NEIS_NUMBER = new Intl.NumberFormat("ko-KR");

function getOpoongNeisCounts(value) {
  // Match the upstream treatment of a trailing line break.
  const text = value.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  let bytes = 0;
  for (const char of text) {
    if (char === "\n") {
      bytes += 2;
    } else if (NEIS_SINGLE_BYTE_SYMBOLS.test(char)) {
      bytes += 1;
    } else {
      const codePoint = char.codePointAt(0);
      if (codePoint <= 0x7f) bytes += 1;
      else if (codePoint <= 0x7ff) bytes += 2;
      else if (codePoint <= 0xffff) bytes += 3;
      else bytes += 4;
    }
  }
  return {bytes, withSpaces: text.length, withoutSpaces: text.replace(/[ \n]/g, "").length};
}

function initOpoongCounter() {
  const input = $("#neisText");
  const category = $("#neisCategory");
  const meter = $("#neisMeter");
  const copy = $("#neisCopy");
  const clear = $("#neisClear");
  const actionStatus = $("#neisActionStatus");
  function render() {
    const {bytes, withSpaces, withoutSpaces} = getOpoongNeisCounts(input.value);
    const limit = Number(category.selectedOptions[0].dataset.limit);
    const remaining = limit - bytes;
    const number = value => NEIS_NUMBER.format(value);
    $("#neisBytes").textContent = number(bytes);
    $("#neisLimit").textContent = `/ ${number(limit)} B`;
    $("#neisWithSpaces").textContent = `${number(withSpaces)}자`;
    $("#neisWithoutSpaces").textContent = `${number(withoutSpaces)}자`;
    const message = remaining < 0 ? `${number(-remaining)}바이트 초과했어요`
      : remaining === 0 ? "바이트 한도에 도달했어요" : `${number(remaining)}바이트 남았어요`;
    $("#neisRemaining").textContent = message;
    $("#neisResults").dataset.level = remaining < 0 ? "over" : bytes >= limit * 0.9 ? "near" : "ok";
    meter.style.setProperty("--used", `${Math.min(100, bytes / limit * 100)}%`);
    meter.setAttribute("aria-valuemax", limit);
    meter.setAttribute("aria-valuenow", Math.min(bytes, limit));
    meter.setAttribute("aria-valuetext", message);
    copy.disabled = clear.disabled = !input.value;
    actionStatus.textContent = "";
  }

  input.addEventListener("input", render);
  input.addEventListener("compositionend", render);
  category.addEventListener("change", render);
  clear.addEventListener("click", () => {
    input.value = "";
    render();
    input.focus();
  });
  copy.addEventListener("click", async () => {
    try {
      if (!await copyTextReliable(input.value)) throw new Error("Clipboard unavailable");
      actionStatus.textContent = "복사했어요.";
    } catch {
      input.focus();
      input.select();
      actionStatus.textContent = "선택한 텍스트를 직접 복사해 주세요.";
    }
  });
  render();
}

document.addEventListener("DOMContentLoaded", () => {
  const grade = readOpoongPreference(OPOONG_GRADE_KEY);
  if (["1", "2", "3"].includes(grade)) opoongGrade = grade;
  $("#examGrade").value = opoongGrade;
  $("#examGrade").addEventListener("change", event => setOpoongGrade(event.target.value));
  $("#regularTimetableButton").addEventListener("click", () => setOpoongTimetable("regular", true));
  $("#examTimetableButton").addEventListener("click", () => setOpoongTimetable("exam", true));
  initOpoongCounter();
});

window.addEventListener("load", () => {
  initOpoongRelease();
  let knownDate = opoongKoreaDate();
  function refreshOnDateChange() {
    const today = opoongKoreaDate();
    if (today === knownDate) return;
    knownDate = today;
    homeRenderTodayTimetable();
    renderPersonalHeroLine();
    if ($("#view-timetable").classList.contains("active")) {
      if (opoongExamDay()) setOpoongTimetable("exam");
      else renderOpoongExam();
    }
  }
  window.setInterval(refreshOnDateChange, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshOnDateChange();
  });
});
