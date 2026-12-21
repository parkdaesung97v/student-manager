// 화면 전체 코드 (프레임워크 없이 순수 JavaScript)
// 사용자가 입력한 값(이름 등)은 항상 textContent로 넣어서, 악성 코드가 실행되지 않게 합니다.

const KEY = "student-manager-password";
const app = document.getElementById("app");

// ---------- 작은 도구들 ----------
// h("div", {class: "x", onClick: fn}, "글자", 다른요소) -> 요소를 만들어 줍니다.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "value") el.value = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 서버 부르기. 로그인 문제(401)면 저장한 비밀번호를 지우고 로그인 화면으로 갑니다.
async function api(method, path, body) {
  const headers = { "Content-Type": "application/json" };
  const pw = sessionStorage.getItem(KEY);
  if (pw) headers.Authorization = "Bearer " + encodeURIComponent(pw);
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("인터넷 연결을 확인해주세요");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.code === "auth" && path !== "/api/login") {
      sessionStorage.removeItem(KEY);
      showLogin();
    }
    throw new Error(data.error || "문제가 생겼어요. 잠시 뒤 다시 시도해주세요");
  }
  return data;
}

function message() {
  const el = h("p", { class: "msg", role: "status" });
  el.show = (text, kind = "ok") => { el.textContent = text; el.className = "msg " + kind; };
  return el;
}

// 오류가 나면 숨기지 않고 화면에 보여줍니다.
async function run(msg, fn) {
  try { await fn(); } catch (e) { msg.show(e.message, "err"); }
}

function statusBadge(status) {
  const cls = { 수강중: "ing", 수료: "done", 중도포기: "drop" }[status] ?? "";
  return h("span", { class: "badge " + cls }, status);
}

function rateCell(rate) {
  if (rate === null || rate === undefined) return h("span", { class: "muted" }, "-");
  return h("span", { class: rate < 70 ? "low" : "" }, rate + "%");
}

function courseSelect(courses, selected, onChange, withAll = false) {
  const sel = h("select", { onChange: () => onChange(sel.value) },
    withAll ? h("option", { value: "" }, "전체 강좌") : null,
    courses.map((c) => h("option", { value: c.id, selected: String(c.id) === String(selected) }, c.name)));
  return sel;
}

// ---------- 로그인 ----------
function showLogin() {
  const pw = h("input", { type: "password", placeholder: "관리자 비밀번호", autocomplete: "current-password" });
  const msg = message();
  const btn = h("button", { class: "btn primary", type: "submit" }, "로그인");
  const form = h("form", { class: "login", onSubmit: async (e) => {
    e.preventDefault();
    btn.disabled = true;
    msg.show("");
    try {
      await api("POST", "/api/login", { password: pw.value });
      sessionStorage.setItem(KEY, pw.value.trim());
      showMain();
    } catch (err) {
      msg.show(err.message, "err");
    }
    btn.disabled = false;
  } },
  h("h1", {}, "수강생 관리"),
  h("p", { class: "muted" }, "담당자 전용입니다. 비밀번호를 입력해주세요."),
  pw, msg, btn);
  app.replaceChildren(form);
  pw.focus();
}

// ---------- 메인 틀 ----------
const TABS = [
  ["students", "수강생"],
  ["courses", "강좌"],
  ["attendance", "출석 체크"],
  ["notice", "AI 안내문"],
];
let currentTab = "students";

async function showMain() {
  const body = h("div");
  const tabs = h("nav", { class: "tabs" }, TABS.map(([id, label]) =>
    h("button", { class: id === currentTab ? "on" : "", onClick: () => { currentTab = id; showMain(); } }, label)));
  app.replaceChildren(h("div", { class: "wrap" },
    h("header", { class: "top" },
      h("h1", {}, "수강생 관리"),
      h("button", { class: "btn small", onClick: () => { sessionStorage.removeItem(KEY); showLogin(); } }, "로그아웃")),
    tabs, body));
  const screens = { students: studentsScreen, courses: coursesScreen, attendance: attendanceScreen, notice: noticeScreen };
  try {
    const { courses } = await api("GET", "/api/courses");
    await screens[currentTab](body, courses);
  } catch (e) {
    body.replaceChildren(h("p", { class: "msg err" }, e.message));
  }
}

// ---------- 강좌 ----------
async function coursesScreen(body, courses) {
  const name = h("input", { placeholder: "예: 웹 프로그래밍 기초", maxlength: 50 });
  const start = h("input", { type: "date" });
  const end = h("input", { type: "date" });
  const msg = message();
  const add = async () => run(msg, async () => {
    await api("POST", "/api/courses", { name: name.value, start_date: start.value, end_date: end.value });
    showMain();
  });

  body.replaceChildren(
    h("div", { class: "card" }, h("h2", {}, "강좌 등록"),
      h("div", { class: "row" },
        h("label", { class: "f" }, "강좌명", name),
        h("label", { class: "f" }, "시작일", start),
        h("label", { class: "f" }, "종료일", end),
        h("button", { class: "btn primary", onClick: add }, "등록")),
      msg),
    h("div", { class: "card" }, h("h2", {}, "강좌 목록"),
      courses.length === 0 ? h("p", { class: "empty" }, "등록된 강좌가 없어요") :
        h("div", { class: "table-wrap" }, h("table", {},
          h("thead", {}, h("tr", {}, ["강좌명", "기간", "수강생 수"].map((t) => h("th", {}, t)))),
          h("tbody", {}, courses.map((c) => h("tr", {},
            h("td", {}, c.name), h("td", {}, `${c.start_date} ~ ${c.end_date}`), h("td", {}, c.student_count + "명"))))))));
}

// ---------- 수강생 ----------
let studentFilter = "";

async function studentsScreen(body, courses) {
  const { students } = await api("GET", "/api/students" + (studentFilter ? `?course_id=${studentFilter}` : ""));
  const msg = message();

  const dlg = h("dialog");
  async function openForm(id) {
    let s = { name: "", phone: "", course_id: courses[0]?.id, status: "수강중" };
    if (id) s = (await api("GET", "/api/students/" + id)).student; // 수정할 때만 전체 연락처를 가져옴
    const name = h("input", { value: s.name, maxlength: 30 });
    const phone = h("input", { value: s.phone, placeholder: "010-1234-5678", inputmode: "tel" });
    const course = courseSelect(courses, s.course_id, () => {});
    const status = h("select", {}, ["수강중", "수료", "중도포기"].map((v) => h("option", { value: v, selected: v === s.status }, v)));
    const fmsg = message();
    dlg.replaceChildren(
      h("h2", {}, id ? "수강생 수정" : "수강생 등록"),
      h("div", { class: "row" },
        h("label", { class: "f" }, "이름", name),
        h("label", { class: "f" }, "연락처", phone),
        h("label", { class: "f" }, "강좌", course),
        h("label", { class: "f" }, "상태", status)),
      fmsg,
      h("div", { class: "row", style: "flex-direction:row;justify-content:flex-end" },
        h("button", { class: "btn", onClick: () => dlg.close() }, "취소"),
        h("button", { class: "btn primary", onClick: () => run(fmsg, async () => {
          const payload = { name: name.value, phone: phone.value, course_id: Number(course.value), status: status.value };
          await api(id ? "PUT" : "POST", id ? "/api/students/" + id : "/api/students", payload);
          dlg.close();
          showMain();
        }) }, "저장")));
    dlg.showModal();
  }

  async function remove(s) {
    if (!confirm(`${s.name} 수강생을 삭제할까요? 출석 기록도 함께 사라지고 되돌릴 수 없어요.`)) return;
    await run(msg, async () => { await api("DELETE", "/api/students/" + s.id); showMain(); });
  }

  const rows = students.map((s) => h("tr", {},
    h("td", {}, s.name), h("td", {}, s.phone_masked), h("td", {}, s.course_name),
    h("td", {}, statusBadge(s.status)), h("td", {}, rateCell(s.rate)),
    h("td", {},
      h("button", { class: "btn small", onClick: () => run(msg, () => openForm(s.id)) }, "수정"), " ",
      h("button", { class: "btn small danger", onClick: () => remove(s) }, "삭제"))));

  body.replaceChildren(
    h("div", { class: "card" },
      h("div", { class: "row" },
        h("label", { class: "f" }, "강좌 보기", courseSelect(courses, studentFilter, (v) => { studentFilter = v; showMain(); }, true)),
        h("button", { class: "btn primary", disabled: courses.length === 0, onClick: () => run(msg, () => openForm()) }, "수강생 등록")),
      courses.length === 0 ? h("p", { class: "muted" }, "먼저 강좌 탭에서 강좌를 등록해주세요.") : null,
      msg,
      students.length === 0 ? h("p", { class: "empty" }, "수강생이 없어요") :
        h("div", { class: "table-wrap" }, h("table", {},
          h("thead", {}, h("tr", {}, ["이름", "연락처", "강좌", "상태", "출석률", ""].map((t) => h("th", {}, t)))),
          h("tbody", {}, rows)))),
    dlg);
}

// ---------- 출석 체크 ----------
let attCourse = "";
let attDate = today();

async function attendanceScreen(body, courses) {
  if (courses.length === 0) {
    body.replaceChildren(h("div", { class: "card" }, h("p", { class: "empty" }, "먼저 강좌를 등록해주세요")));
    return;
  }
  if (!courses.some((c) => String(c.id) === String(attCourse))) attCourse = courses[0].id;
  const msg = message();
  const dateInput = h("input", { type: "date", value: attDate, onChange: () => { attDate = dateInput.value; showMain(); } });
  const head = h("div", { class: "row" },
    h("label", { class: "f" }, "강좌", courseSelect(courses, attCourse, (v) => { attCourse = v; showMain(); })),
    h("label", { class: "f" }, "날짜", dateInput));

  let data;
  try {
    data = await api("GET", `/api/attendance?course_id=${attCourse}&date=${attDate}`);
  } catch (e) {
    body.replaceChildren(h("div", { class: "card" }, head, h("p", { class: "msg err" }, e.message)));
    return;
  }

  const boxes = data.students.map((s) => ({ s, box: h("input", { type: "checkbox", checked: s.present === null ? true : s.present === 1 }) }));
  const save = () => run(msg, async () => {
    await api("PUT", "/api/attendance", {
      course_id: Number(attCourse), date: attDate,
      records: boxes.map(({ s, box }) => ({ student_id: s.id, present: box.checked })),
    });
    msg.show("저장했어요. 출석률이 새로 계산됩니다.");
    setTimeout(showMain, 700);
  });

  body.replaceChildren(h("div", { class: "card" }, head,
    h("p", { class: "muted" }, data.saved ? "이 날짜는 이미 저장했어요. 고치고 다시 저장할 수 있어요." : "처음에는 모두 출석으로 표시돼요. 결석한 사람만 체크를 풀어주세요."),
    data.students.length === 0 ? h("p", { class: "empty" }, "수강중인 수강생이 없어요") :
      h("div", { class: "table-wrap" }, h("table", { class: "checks" },
        h("thead", {}, h("tr", {}, ["출석", "이름", "현재 출석률"].map((t) => h("th", {}, t)))),
        h("tbody", {}, boxes.map(({ s, box }) => h("tr", {},
          h("td", {}, box), h("td", {}, s.name), h("td", {}, rateCell(s.rate))))))),
    msg,
    data.students.length ? h("button", { class: "btn primary", onClick: save }, "출석 저장") : null));
}

// ---------- AI 안내문 ----------
let noticeCourse = "";
let noticeKind = "start";
const KIND_LABEL = { start: "개강 안내", remind: "출석 독려", finish: "수료 안내" };

async function noticeScreen(body, courses) {
  if (courses.length === 0) {
    body.replaceChildren(h("div", { class: "card" }, h("p", { class: "empty" }, "먼저 강좌를 등록해주세요")));
    return;
  }
  if (!courses.some((c) => String(c.id) === String(noticeCourse))) noticeCourse = courses[0].id;

  const msg = message();
  const lowBox = h("div");
  const result = h("textarea", { placeholder: "여기에 안내문 초안이 나타나요. 마음대로 고칠 수 있어요.", "aria-label": "안내문 초안" });
  const copyBtn = h("button", { class: "btn", disabled: true }, "복사");
  const genBtn = h("button", { class: "btn primary" }, "안내문 만들기");
  result.addEventListener("input", () => { copyBtn.disabled = result.value.trim() === ""; });

  const kindSel = h("select", { onChange: () => { noticeKind = kindSel.value; showMain(); } },
    Object.entries(KIND_LABEL).map(([v, l]) => h("option", { value: v, selected: v === noticeKind }, l)));

  // 출석 독려일 때는 출석률 낮은 수강생 목록을 같이 보여줍니다.
  if (noticeKind === "remind") {
    try {
      const { threshold, students } = await api("GET", `/api/low-attendance?course_id=${noticeCourse}`);
      lowBox.className = "lowlist";
      lowBox.append(h("strong", {}, `출석률 ${threshold}% 미만 수강생 (${students.length}명)`));
      if (students.length === 0) lowBox.append(h("p", { class: "muted" }, "해당하는 수강생이 없어요."));
      else lowBox.append(h("ul", {}, students.map((s) => h("li", {}, `${s.name} · ${s.phone_masked} · 출석률 ${s.rate}%`))));
    } catch (e) {
      lowBox.append(h("p", { class: "msg err" }, e.message));
    }
  }

  genBtn.addEventListener("click", async () => {
    genBtn.disabled = true;
    genBtn.textContent = "만드는 중...";
    msg.show("");
    await run(msg, async () => {
      const { text } = await api("POST", "/api/notice", { course_id: Number(noticeCourse), kind: noticeKind });
      result.value = text;
      copyBtn.disabled = false;
      msg.show("초안을 만들었어요. 내용을 확인하고 고쳐서 쓰세요. (문자는 직접 보내야 해요)");
    });
    genBtn.disabled = false;
    genBtn.textContent = "안내문 만들기";
  });

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(result.value);
    } catch {
      result.select();
      document.execCommand("copy"); // 오래된 브라우저용 대비책
    }
    msg.show("복사했어요.");
  });

  body.replaceChildren(h("div", { class: "card" },
    h("div", { class: "row" },
      h("label", { class: "f" }, "강좌", courseSelect(courses, noticeCourse, (v) => { noticeCourse = v; showMain(); })),
      h("label", { class: "f" }, "안내 종류", kindSel),
      genBtn),
    lowBox, msg, result,
    h("div", { class: "row", style: "margin-top:10px" }, copyBtn)));
}

// ---------- 시작 ----------
if (sessionStorage.getItem(KEY)) showMain(); else showLogin();
