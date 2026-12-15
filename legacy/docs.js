// ─────────────────────────────────────────────────────────────
// Patta / Chitta, FMB sketch and EC dialogs.
// Talks only to our server (/api/docs/...), which forwards to the document fetcher
// (PlotChoice Document Fetcher: routes/view_patta_routes.py, fmb_routes.py, ec_routes.py).
// The user does the one human step: OTP (Patta, FMB) or captcha (EC).
// ─────────────────────────────────────────────────────────────
const Docs = (() => {
  const EC_YEARS_BACK = 30;
  const enc = encodeURIComponent;
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  let getParcel = () => null;
  const hierCache = {};

  async function api(path, body) {
    const r = await fetch(
      path,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    );
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const d = j.detail;
      const msg =
        typeof d === "string"
          ? d
          : Array.isArray(d)
            ? d
                .map((x) =>
                  `${(x.loc || []).slice(-1)[0] || ""} ${x.msg || ""}`.trim(),
                )
                .join("; ")
            : d
              ? JSON.stringify(d)
              : `HTTP ${r.status}`;
      throw new Error(msg);
    }
    return j;
  }

  // ---- hierarchy -> [{label, value, children}]
  // Fetcher shapes: EC {zone: {label, districts: {code: {label, sros: {code: {label}}}}}}
  //                 eservices {district: {label, taluks: {code: {label}}}}
  const KIDS = ["children", "districts", "sros", "taluks", "items"];
  function toList(x) {
    if (!x) return [];
    if (Array.isArray(x))
      return x.map((it) =>
        typeof it !== "object"
          ? { label: String(it), value: String(it), children: [] }
          : {
              label: String(
                it.label ?? it.name ?? it.text ?? it.value ?? it.code,
              ),
              value: String(it.value ?? it.code ?? it.label),
              children: toList(KIDS.map((k) => it[k]).find(Boolean)),
            },
      );
    if (typeof x === "object")
      return Object.entries(x)
        .map(([code, v]) =>
          v && typeof v === "object"
            ? {
                label: String(v.label ?? v.name ?? code),
                value: String(v.value ?? v.code ?? code),
                children: toList(KIDS.map((k) => v[k]).find(Boolean)),
              }
            : { label: String(v), value: code, children: [] },
        )
        .sort((a, b) => a.label.localeCompare(b.label));
    return [];
  }

  // ---- fuzzy names (Tamil transliteration: Iluppur ~ Illupur, Vilathuppatti ~ Vilathuppatty)
  const key = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/\(.*?\)/g, "")
      .replace(/[^a-z]/g, "")
      .replace(/y/g, "i")
      .replace(/(.)\1+/g, "$1");
  function sim(a, b) {
    a = key(a);
    b = key(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.startsWith(b) || b.startsWith(a)) return 0.9;
    const bg = (s) => {
      const m = new Map();
      for (let i = 0; i < s.length - 1; i++) {
        const g = s.slice(i, i + 2);
        m.set(g, (m.get(g) || 0) + 1);
      }
      return m;
    };
    const A = bg(a),
      B = bg(b);
    let inter = 0;
    A.forEach((n, g) => (inter += Math.min(n, B.get(g) || 0)));
    return (2 * inter) / (a.length + b.length - 2 || 1);
  }
  function bestByName(list, name, min = 0.72) {
    let top = null,
      score = 0;
    list.forEach((o) => {
      const s = sim(o.label, name);
      if (s > score) {
        score = s;
        top = o;
      }
    });
    return score >= min ? top : null;
  }
  // exact code first (TN revenue codes on the parcel = eservices values: "22", "14" -> "14/Y", "036"), then name
  function pick(list, code, name) {
    if (code) {
      const c = String(code).trim();
      const hit =
        list.find((o) => o.value === c) ||
        list.find((o) => o.value.split("/")[0] === c) ||
        list.find(
          (o) =>
            /^\d+$/.test(c) &&
            /^\d+/.test(o.value) &&
            parseInt(o.value, 10) === parseInt(c, 10) &&
            o.value.replace(/^\d+/, "") === "",
        );
      if (hit) return hit;
    }
    return name ? bestByName(list, name) : null;
  }
  function fill(sel, list, chosen) {
    sel.innerHTML =
      `<option value="">— select —</option>` +
      list
        .map((o, i) => `<option value="${i}">${esc(o.label)}</option>`)
        .join("");
    sel._list = list;
    if (chosen && list.includes(chosen)) {
      sel.value = String(list.indexOf(chosen));
      sel.classList.add("auto");
    } else sel.classList.remove("auto");
  }
  // "ai:claude (claude-sonnet-5-5)" -> "Claude (claude-sonnet-5-5)"; "rules" -> "rules on this computer"
  const aiLabel = (m) =>
    !m
      ? "–"
      : m === "rules"
        ? "rules on this computer"
        : String(m).replace(
            /^ai:(\w+)/,
            (_, p) =>
              ({ claude: "Claude", gemini: "Gemini", groq: "Groq" })[p] || p,
          );
  const picked = (sel) => (sel._list || [])[sel.value] || null;

  // ---- modal shell
  function open(title, html) {
    $("docTitle").textContent = title;
    $("docBody").innerHTML = html;
    $("docModal").style.display = "flex";
  }
  function close() {
    $("docModal").style.display = "none";
    try {
      if (getParcel) persist(getParcel());
    } catch (e) {
      /* ignore */
    }
  }
  function closeByUser() {
    reportAfterEC = false;
    chain = null;
    close();
  } // user stopped the land report run
  function busy(on, msg) {
    $("docBody")
      .querySelectorAll("button,input,select")
      .forEach((el) => (el.disabled = on));
    $("docStatus").innerHTML = on
      ? `<span class="spin"></span> ${esc(msg || "Working…")}`
      : "";
  }
  const err = (m) => {
    $("docStatus").innerHTML = `<span class="derr">${esc(m)}</span>`;
  };
  const ok = (m) => {
    $("docStatus").innerHTML = `<span class="dok">✓ ${esc(m)}</span>`;
    try {
      persist(getParcel());
    } catch (e) {
      /* ignore */
    }
  };
  // The map often has no sub-division; once a step finds it (picked from eservices' list or typed), reuse it.
  const subFor = (p) =>
    (p && FACTS[p.id] && FACTS[p.id].subdiv_used) || p?.subdiv || "";
  const rememberSub = (p, v) => {
    v = String(v || "").trim();
    if (p && v && v !== "-") factsFor(p).subdiv_used = v;
  };
  const parcelLine = (p) =>
    `<div class="dparcel">From map: <b>${esc(p.village)}</b>, ${esc(p.taluk)} taluk, ${esc(p.district)} · Survey <b>${esc(p.survey_no)}</b>${p.subdiv ? "/" + esc(p.subdiv) : ""}</div>`;
  const hierarchy = async (kind) =>
    (hierCache[kind] ??= toList(await api(`/api/docs/${kind}/hierarchy`)));
  async function checkFetcher() {
    const s = await api("/api/docs/status").catch(() => ({ reachable: false }));
    if (!s.reachable)
      throw new Error(
        `Document fetcher not reachable (${s.fetcher_url || "FETCHER_URL"}). Start it — or run tools/mock_fetcher.py for a test.`,
      );
  }

  // =================== Patta / FMB (eservices.tn.gov.in, OTP) ===================
  async function openEservices(kind, opts = {}) {
    const p = getParcel();
    if (!p) return;
    const rc = p.rev_codes || {};
    const isFmb = kind === "fmb",
      isAreg = kind === "areg",
      surveyOnly = isFmb || isAreg;
    open(
      isFmb
        ? "FMB sketch"
        : isAreg
          ? "A-Register – land type"
          : "Patta / Chitta",
      `${parcelLine(p)}
      <div class="xloc"><b>${esc(p.district || "")}</b> › <b>${esc(p.taluk || "")}</b> taluk › <b>${esc(p.village || "")}</b>
        <span class="dhint">${rc.district ? `codes ${esc(rc.district)} / ${esc(rc.taluk)} / ${esc(rc.village)} · ` : ""}the fetcher picks these in eservices' own dropdowns</span></div>
      ${
        opts.forReport
          ? `<div class="rprun"><b>${esc(stepLabel())} · ${isAreg ? "A-Register (temple / water body / poramboke)" : "Patta / Chitta"}</b> The form fills by itself and the OTP goes to your saved mobile number. Type the OTP; the next step starts by itself.
        <a href="#" id="xSkip">Skip this step</a></div>`
          : ""
      }
      ${isAreg ? `<div class="dhint">The A-Register says whether this survey is private (ryotwari) or government / temple / water-body / poramboke land.</div>` : ""}
      ${
        surveyOnly
          ? ""
          : `<div class="drow"><b>Search by</b>
        <label class="inl"><input type="radio" name="xBy" value="survey" checked> Survey number</label>
        <label class="inl"><input type="radio" name="xBy" value="patta"> Patta number</label></div>`
      }
      <div class="dgrid3" id="xSurveyBox">
        <label>Survey no<input id="xS" value="${esc(p.survey_no)}"></label>
        <label>Sub-div<input id="xSub" value="${esc(subFor(p))}" placeholder="${surveyOnly ? "- for none" : "if any"}"></label><span></span></div>
      <div class="dgrid3" id="xPattaBox" style="display:none"><label>Patta no<input id="xP"></label><span></span><span></span></div>
      <div class="dgrid3"><label>Mobile no (OTP goes here)<input id="xM" inputmode="numeric" maxlength="10" placeholder="10 digits"></label>
        <span class="dhint" style="grid-column:span 2">Use your own number. eservices.tn.gov.in sends the OTP to it.</span></div>
      <button class="dbtn" id="xGo">Get OTP</button>
      <div id="xOtpBox" style="display:none" class="drow">
        <label>OTP<input id="xOtp" inputmode="numeric" maxlength="6" placeholder="6 digits"></label>
        <button class="dbtn" id="xOtpGo">Submit OTP</button></div>
      <div id="docStatus" class="dstatus"></div><div id="xResult"></div>`,
    );
    const by = () =>
      surveyOnly
        ? "survey"
        : document.querySelector("input[name=xBy]:checked").value;
    document.querySelectorAll("input[name=xBy]").forEach(
      (r) =>
        (r.onchange = () => {
          $("xSurveyBox").style.display = by() === "survey" ? "" : "none";
          $("xPattaBox").style.display = by() === "survey" ? "none" : "";
        }),
    );
    const body = (mob = "") => {
      const common = {
        district: p.district,
        taluk: p.taluk,
        village: p.village,
        mobile_no: mob,
        district_code: rc.district || "",
        taluk_code: rc.taluk || "",
        village_code: rc.village || "",
      };
      if (isAreg)
        return {
          ...common,
          survey_no: $("xS").value.trim(),
          sub_division: $("xSub").value.trim() || "-",
        };
      return isFmb
        ? {
            ...common,
            survey_no: $("xS").value.trim(),
            subdiv_no: $("xSub").value.trim() || "-",
          }
        : {
            ...common,
            search_by: by(),
            survey_no: by() === "survey" ? $("xS").value.trim() : "",
            sub_division: by() === "survey" ? $("xSub").value.trim() : "",
            patta_no: by() === "patta" ? $("xP").value.trim() : "",
          };
    };
    let sid = null,
      filled = null; // filled = promise of the background form fill
    const otpAsked = (mob, r = {}) => {
      busy(false);
      $("xOtpBox").style.display = "";
      $("xGo").disabled = false;
      $("xGo").textContent = "Resend OTP";
      $("xOtp").focus();
      const who = `${esc(mob.slice(0, 2))}••••••${esc(mob.slice(-2))}`;
      $("docStatus").innerHTML =
        r.otp_confirmed === false
          ? `<span class="derr">eservices did not confirm that the OTP was sent to ${who}.</span> Wait 2–3 minutes. If no SMS comes, this number has probably reached eservices' OTP limit for today (it allows only a few OTPs per number). Try again later or use another mobile number. An OTP from an earlier search (e.g. the Patta) cannot be reused – each one works only for its own search.`
          : `${r.otp_message ? `eservices: “${esc(r.otp_message)}”. ` : ""}OTP requested for ${who}. It can take 1–3 minutes; enter it within 5 minutes.`;
    };

    // Start filling eservices straight away (district, taluk, village, survey). Only Get OTP needs the mobile.
    const startFill = () => {
      if (!p.district || !p.taluk || !p.village) {
        err("This plot has no district/taluk/village on the map.");
        return null;
      }
      if (by() === "survey" && !$("xS").value.trim()) return null;
      sid = null;
      busy(
        true,
        "Opening eservices.tn.gov.in and choosing district / taluk / village… type your mobile number meanwhile",
      );
      return (filled = api(`/api/docs/${kind}/start-search`, body())
        .then((r) => {
          sid = r.session_id;
          busy(false);
          ok(
            "eservices form filled. Enter your mobile number and press Get OTP.",
          );
          return true;
        })
        .catch((e) => {
          busy(false);
          err(e.message);
          filled = null;
          offerSubdivs(e.message);
          return false;
        }));
    };
    // "Survey 374 has sub-divisions on eservices: 1, 2, 3. Enter one…" -> one button per sub-division
    const offerSubdivs = (msg) => {
      const m = String(msg).match(
        /sub-divisions on eservices:\s*([^.]+)\.|Listed:\s*([^.]+)/i,
      );
      if (!m) return;
      const list = (m[1] || m[2])
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 40);
      if (!list.length) return;
      $("docStatus").innerHTML =
        `<span class="derr">Survey ${esc($("xS").value)} has ${list.length} sub-divisions on eservices. Which one is this plot?</span>
        <div class="drow" style="flex-wrap:wrap;gap:6px;margin-top:6px">${list.map((v) => `<button class="dbtn link xsubpick" data-v="${esc(v)}">${esc(v)}</button>`).join("")}</div>`;
      $("docStatus")
        .querySelectorAll(".xsubpick")
        .forEach(
          (b) =>
            (b.onclick = () => {
              $("xSub").value = b.dataset.v;
              startFill();
            }),
        );
    };
    try {
      $("xM").value = localStorage.getItem("lv_mobile") || "";
    } catch (e) {
      /* storage off */
    }
    $("xM").onkeydown = (e) => {
      if (e.key === "Enter") $("xGo").click();
    };
    checkFetcher()
      .then(startFill)
      .then((okFill) => {
        // land report: send the OTP to the saved number straight away
        if (
          opts.forReport &&
          okFill === true &&
          /^\d{10}$/.test($("xM").value.trim())
        )
          $("xGo").click();
      })
      .catch((e) => err(e.message));
    if ($("xSkip"))
      $("xSkip").onclick = (ev) => {
        ev.preventDefault();
        nextStep();
      };
    ["xS", "xSub", "xP"].forEach(
      (id) =>
        $(id) &&
        ($(id).onchange = () => {
          if (
            !$("xOtpBox").style.display ||
            $("xOtpBox").style.display === "none"
          )
            startFill();
        }),
    );
    document.querySelectorAll("input[name=xBy]").forEach((r) =>
      r.addEventListener("change", () => {
        if (by() === "survey") startFill();
      }),
    );

    $("xGo").onclick = async () => {
      const mob = $("xM").value.trim();
      if (!/^\d{10}$/.test(mob)) return err("Enter a 10-digit mobile number.");
      try {
        localStorage.setItem("lv_mobile", mob);
      } catch (e) {
        /* storage off */
      }
      if (by() === "survey" && !$("xS").value.trim())
        return err("Enter the survey number.");
      if (by() === "patta" && !$("xP").value.trim())
        return err("Enter the patta number.");
      $("xGo").disabled = true;
      try {
        if (!filled) startFill();
        if (filled) {
          busy(true, "Waiting for the eservices form to finish filling…");
          await filled;
        }
        let res;
        if (sid) {
          busy(true, "Requesting OTP…");
          res = await api(`/api/docs/${kind}/send-otp`, {
            session_id: sid,
            mobile_no: mob,
          });
        } else {
          busy(
            true,
            "Opening eservices.tn.gov.in and requesting OTP… (up to a minute)",
          );
          res = await api(`/api/docs/${kind}/start-search`, body(mob));
          sid = res.session_id;
        }
        otpAsked(mob, res);
      } catch (e) {
        if (/session expired|not found/i.test(e.message) && sid) {
          // old eservices session was closed: start over once
          sid = null;
          filled = null;
          try {
            busy(
              true,
              "The earlier eservices session had closed. Opening a new one and requesting the OTP…",
            );
            const res = await api(`/api/docs/${kind}/start-search`, body(mob));
            sid = res.session_id;
            otpAsked(mob, res);
            return;
          } catch (e2) {
            e = e2;
          }
        }
        busy(false);
        $("xGo").disabled = false;
        sid = null;
        filled = null;
        err(e.message);
      }
    };
    $("xOtpGo").onclick = async () => {
      const otp = $("xOtp").value.trim();
      if (!/^\d{4,8}$/.test(otp)) return err("Enter the OTP.");
      busy(
        true,
        isFmb
          ? "Submitting OTP and downloading the FMB sketch…"
          : "Submitting OTP and reading the record…",
      );
      try {
        const r = await api(`/api/docs/${kind}/submit-otp`, {
          session_id: sid,
          otp_text: otp,
        });
        busy(false);
        $("xOtpBox").style.display = "none";
        if (r.status !== "success") {
          $("xGo").disabled = false;
          return err(r.message || "No record found. Start again.");
        }
        ok(`Fetched from eservices.tn.gov.in · ${new Date().toLocaleString()}`);
        rememberSub(p, $("xSub").value);
        if (isAreg) {
          factsFor(p).areg = {
            when: new Date().toISOString(),
            land: r.land || {},
            fields: r.fields || {},
          };
          setAregTile(r.land || {});
          $("xResult").innerHTML = renderAreg(r, sid);
          if (opts.forReport && chain) {
            $("docStatus").innerHTML =
              `<span class="dok">A-Register read. Next step…</span>`;
            setTimeout(() => nextStep(), 1200);
          }
          return;
        }
        factsFor(p)[isFmb ? "fmb" : "patta"] = {
          when: new Date().toISOString(),
          ...(isFmb
            ? { pdf_url: r.pdf_url }
            : {
                source: "eservices",
                fields: { ...(r.fields || {}), ...(r.summary?.fields || {}) },
                rows: r.rows || [],
                surveys: r.summary?.surveys || [],
              }),
        };
        $("xResult").innerHTML = isFmb
          ? `<a class="dbtn link" href="${esc(r.pdf_url)}" target="_blank">Open FMB sketch (PDF)</a>`
          : renderPatta(r, sid);
        if (opts.forReport && !isFmb && chain) {
          $("docStatus").innerHTML =
            `<span class="dok">Patta read. Next step…</span>`;
          setTimeout(() => nextStep(), 900);
        }
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
  }

  function renderPatta(r, sid) {
    const f = r.fields || {},
      rows = r.rows || [];
    let h = "";
    if (Object.keys(f).length)
      h += `<table class="dtab">${Object.entries(f)
        .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
        .join("")}</table>`;
    if (rows.length && Array.isArray(rows[0])) {
      // fetcher returns rows as lists of cells
      const multi = rows.filter((r) => r.length > 2); // 2-cell rows are already in the fields table
      if (multi.length)
        h += `<table class="dtab">${multi.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;
    } else if (rows.length) {
      const cols = Object.keys(rows[0]);
      h += `<table class="dtab"><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${rows.map((rw) => `<tr>${cols.map((c) => `<td>${esc(rw[c])}</td>`).join("")}</tr>`).join("")}</table>`;
    }
    if (r.table_html)
      h += `<details><summary>Portal table as shown</summary><iframe class="dframe" sandbox="" srcdoc="${esc(`<meta charset=utf-8><style>body{font:12px system-ui}td,th{border:1px solid #ccc;padding:3px}</style><table>${r.table_html}</table>`)}"></iframe></details>`;
    if (r.pdf_available)
      h += `<a class="dbtn link" href="/api/docs/patta/download/${enc(sid)}" target="_blank">Download Patta PDF</a>`;
    return (
      h +
      `<div class="dhint">Owner details shown for this request only. Confirm against the official extract before acting.</div>`
    );
  }

  // =================== TSLR extract (urban: town survey land register, OTP) ===================
  // The map has no ward / block for town plots, so the fetcher fills what it can and returns the
  // portal's own list whenever it needs a choice (town, ward, block, survey, sub-division).
  async function openTslr(opts = {}) {
    const p = getParcel();
    if (!p) return;
    const rc = p.rev_codes || {};
    open(
      "TSLR extract – town land",
      `${parcelLine(p)}
      ${
        opts.forReport
          ? `<div class="rprun"><b>${esc(stepLabel())} · TSLR (town land record)</b> Pick ward / block if asked, then type the OTP; the next step starts by itself.
        <a href="#" id="xSkip">Skip this step</a></div>`
          : ""
      }
      <div class="dhint">For land inside a town or city (Chennai, municipalities). Leave ward / block empty if you don't know them; the portal's list will be shown to pick from.</div>
      <div class="dgrid3"><label>Town<input id="tTown" value="${esc(p.village)}"></label>
        <label>Ward<input id="tWard" placeholder="pick from list"></label>
        <label>Block<input id="tBlock" placeholder="pick from list"></label></div>
      <div class="dgrid3"><label>Town survey no<input id="tS" value="${esc(p.survey_no)}"></label>
        <label>Sub-div<input id="tSub" value="${esc(subFor(p))}" placeholder="- for none"></label><span></span></div>
      <button class="dbtn" id="tFill">Fill the TSLR form</button>
      <div id="tChoose"></div>
      <div class="dgrid3" id="tMobBox" style="display:none"><label>Mobile no (OTP goes here)<input id="xM" inputmode="numeric" maxlength="10" placeholder="10 digits"></label>
        <button class="dbtn" id="tOtp">Get OTP</button><span></span></div>
      <div id="xOtpBox" style="display:none" class="drow">
        <label>OTP<input id="xOtp" inputmode="numeric" maxlength="6" placeholder="6 digits"></label>
        <button class="dbtn" id="xOtpGo">Submit OTP</button></div>
      <div id="docStatus" class="dstatus"></div><div id="xResult"></div>`,
    );
    try {
      $("xM").value = localStorage.getItem("lv_mobile") || "";
    } catch (e) {
      /* storage off */
    }
    let sid = null;
    const handle = (r) => {
      busy(false);
      if (r.session_id) sid = r.session_id;
      const picked = Object.entries(r.picked || {})
        .map(([k, v]) => `${esc(k.replace(/_no$/, ""))}: <b>${esc(v)}</b>`)
        .join(" · ");
      if (r.status === "choose" || r.status === "need") {
        $("tChoose").innerHTML =
          `<div class="rprun"><b>Choose the ${esc(r.label)}</b>
            ${r.given ? `“${esc(r.given)}” is not in the portal's list. ` : ""}Pick it from eservices' own list:
            <div class="drow">${
              r.status === "choose"
                ? `<select id="tPick">${r.options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}</select>`
                : `<input id="tPick" placeholder="${esc(r.label)}">`
            }
            <button class="dbtn" id="tPickGo">Continue</button></div></div>`;
        $("tPickGo").onclick = async () => {
          busy(true, `Choosing the ${r.label}…`);
          try {
            handle(
              await api("/api/docs/tslr/choose", {
                session_id: sid,
                field: r.field,
                value: $("tPick").value,
              }),
            );
          } catch (e) {
            busy(false);
            err(e.message);
          }
        };
        return;
      }
      $("tChoose").innerHTML = picked
        ? `<div class="dhint">Filled: ${picked}</div>`
        : "";
      if (r.status === "filled") {
        $("tMobBox").style.display = "";
        $("tFill").disabled = true;
        ok("TSLR form filled. Press Get OTP.");
        if (opts.forReport && /^\d{10}$/.test($("xM").value.trim()))
          $("tOtp").click(); // land report: send the OTP straight away
      }
      if (r.status === "otp_sent") {
        $("xOtpBox").style.display = "";
        $("xOtp").focus();
        $("tOtp").textContent = "Resend OTP";
        $("docStatus").innerHTML =
          r.otp_confirmed === false
            ? `<span class="derr">eservices did not confirm that the OTP was sent.</span> Wait 2–3 minutes; if no SMS comes, this number has probably reached eservices' OTP limit for today. Try later or use another number.`
            : `${r.otp_message ? `eservices: “${esc(r.otp_message)}”. ` : ""}OTP requested. It can take 1–3 minutes; enter it within 5 minutes.`;
      }
    };
    $("tFill").onclick = async () => {
      busy(
        true,
        "Opening eservices.tn.gov.in and filling district / taluk / town…",
      );
      try {
        await checkFetcher();
        handle(
          await api("/api/docs/tslr/start-search", {
            district: p.district,
            taluk: p.taluk,
            district_code: rc.district || "",
            taluk_code: rc.taluk || "",
            town: $("tTown").value.trim(),
            ward_no: $("tWard").value.trim(),
            block_no: $("tBlock").value.trim(),
            survey_no: $("tS").value.trim(),
            subdiv_no: $("tSub").value.trim(),
          }),
        );
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
    $("tOtp").onclick = async () => {
      const mob = $("xM").value.trim();
      if (!/^\d{10}$/.test(mob)) return err("Enter a 10-digit mobile number.");
      try {
        localStorage.setItem("lv_mobile", mob);
      } catch (e) {
        /* storage off */
      }
      busy(true, "Requesting OTP…");
      try {
        const res = await api("/api/docs/tslr/send-otp", {
          session_id: sid,
          mobile_no: mob,
        });
        handle({ ...res, status: "otp_sent" });
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
    $("xOtpGo").onclick = async () => {
      const otp = $("xOtp").value.trim();
      if (!/^\d{4,8}$/.test(otp)) return err("Enter the OTP.");
      busy(true, "Submitting OTP and reading the TSLR extract…");
      try {
        const r = await api("/api/docs/tslr/submit-otp", {
          session_id: sid,
          otp_text: otp,
        });
        busy(false);
        $("xOtpBox").style.display = "none";
        if (r.status !== "success")
          return err(r.message || "No record found. Start again.");
        ok(
          `TSLR extract fetched from eservices.tn.gov.in · ${new Date().toLocaleString()}`,
        );
        const F = factsFor(p),
          when = new Date().toISOString();
        rememberSub(p, (r.picked || {}).subdiv_no || $("tSub").value);
        // In towns the TSLR is the title record, so it fills the Patta slot of the report (unless a Patta is already there)
        if (!F.patta)
          F.patta = {
            source: "tslr",
            when,
            fields: { ...(r.fields || {}), ...(r.summary?.fields || {}) },
            rows: r.rows || [],
            surveys: r.summary?.surveys || [],
          };
        F.tslr = { when, picked: r.picked || {}, land: r.land || {} };
        if (!F.areg) {
          F.areg = { source: "tslr", when, land: r.land || {}, fields: {} };
          setAregTile(r.land || {});
        }
        $("xResult").innerHTML =
          renderAreg({ ...r, pdf_available: false }, sid).replace(
            /<div class="ecbtns">[\s\S]*$/,
            "",
          ) +
          (r.pdf_available
            ? `<a class="dbtn link" href="/api/docs/tslr/download/${enc(sid)}" target="_blank">Open TSLR extract (PDF)</a>`
            : "") +
          `<div class="ecbtns">${reportBtn()}</div>`;
        if (opts.forReport && chain) {
          $("docStatus").innerHTML =
            `<span class="dok">TSLR read. Next step…</span>`;
          setTimeout(() => nextStep(), 1200);
        }
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
    if ($("xSkip"))
      $("xSkip").onclick = (ev) => {
        ev.preventDefault();
        nextStep();
      };
    $("tFill").click(); // start straight away; only choices and the OTP need the person
  }

  // =================== TNGIS GI Viewer (your own login): Patta + FMB + ULPIN + guideline value, no OTP ===================
  async function openTngis(opts = {}) {
    const p = opts.loginOnly ? null : getParcel();
    if (!p && !opts.loginOnly) return;
    open(
      opts.loginOnly
        ? "Log in to TNGIS GI Viewer"
        : "Patta + FMB from TNGIS GI Viewer",
      `${p ? parcelLine(p) : ""}
      ${
        opts.forReport
          ? `<div class="rprun"><b>${esc(stepLabel())} · TNGIS GI Viewer</b> Log in once (captcha); the Patta, FMB and ULPIN are read without an OTP.
        <a href="#" id="xSkip">Skip this step</a></div>`
          : ""
      }
      <div class="dhint">Uses your Tamil Nilam – GI Viewer account (set GIS_MOBILE and GIS_PASSWORD in fetcher/.env). One login works for many plots.</div>
      <div id="gCap"></div><div id="docStatus" class="dstatus"></div><div id="xResult"></div>`,
    );
    if ($("xSkip"))
      $("xSkip").onclick = (ev) => {
        ev.preventDefault();
        nextStep();
      };
    const lookup = async () => {
      busy(
        true,
        "Opening this plot in the GI Viewer and reading Patta, FMB and guideline value… (about 30 s)",
      );
      try {
        const r = await api("/api/docs/tngis/lookup", {
          survey_no: p.survey_no,
          sub_division: subFor(p),
          district: p.district,
          taluk: p.taluk,
          village: p.village,
          lat: p.centroid?.[0] ?? null,
          lon: p.centroid?.[1] ?? null,
        });
        busy(false);
        if (r.status === "need_login") {
          setTngisBadge(false);
          if (r.message) err(r.message);
          return login();
        }
        saveTngis(p, r);
        $("xResult").innerHTML =
          renderTngis(r) + `<div class="ecbtns">${reportBtn()}</div>`;
        ok(`Read from TNGIS GI Viewer · ${new Date().toLocaleString()}`);
        if (opts.forReport && chain) {
          $("docStatus").innerHTML =
            `<span class="dok">TNGIS done. Next step…</span>`;
          setTimeout(() => nextStep(), 1200);
        }
      } catch (e) {
        busy(false);
        err(e.message);
        $("xResult").innerHTML =
          `<div class="rprun"><b>GI Viewer didn't work for this plot.</b> Use eservices instead (1 OTP), or upload the Patta.
          <div class="ecbtns"><button class="dbtn" id="gFallback">Patta from eservices (OTP)</button> <button class="dbtn link" id="gUp">Upload EC / Patta</button></div></div>`;
        $("gFallback").onclick = () => {
          close();
          openEservices("patta", { forReport: !!(opts.forReport && chain) });
        };
        $("gUp").onclick = () => {
          closeByUser();
          openUpload();
        };
      }
    };
    const showCap = (img) => {
      $("gCap").innerHTML =
        `<div class="drow"><img src="${esc(img)}" alt="captcha" style="height:44px;border:1px solid var(--line);background:#fff">
        <a href="#" id="gNew" class="dhint">new captcha</a>
        <label>GI Viewer captcha<input id="gTxt" autocomplete="off" maxlength="10" style="width:130px"></label>
        <button class="dbtn" id="gGo">Log in</button></div>`;
      $("gTxt").focus();
      $("gTxt").onkeydown = (e) => {
        if (e.key === "Enter") $("gGo").click();
      };
      $("gNew").onclick = async (ev) => {
        ev.preventDefault();
        try {
          showCap(
            (await api("/api/docs/tngis/captcha", {})).captcha_image_base64,
          );
        } catch (e) {
          err(e.message);
        }
      };
      $("gGo").onclick = async () => {
        const t = $("gTxt").value.trim();
        if (!t) return err("Type the captcha.");
        busy(true, "Logging in to the GI Viewer…");
        try {
          const r = await api("/api/docs/tngis/submit-login", {
            captcha_text: t,
          });
          busy(false);
          if (r.status !== "logged_in") {
            err(r.message || "Login failed.");
            if (r.captcha_image_base64) showCap(r.captcha_image_base64);
            return;
          }
          $("gCap").innerHTML = "";
          setTngisBadge(true);
          if (opts.loginOnly) {
            ok(
              "Logged in to the GI Viewer. Patta and FMB will now be read without an OTP.",
            );
            setTimeout(close, 1200);
            return;
          }
          lookup();
        } catch (e) {
          busy(false);
          err(e.message);
        }
      };
    };
    const login = async () => {
      busy(true, "Opening the GI Viewer login…");
      try {
        const r = await api("/api/docs/tngis/login", {});
        busy(false);
        if (r.status === "logged_in") {
          setTngisBadge(true);
          return opts.loginOnly
            ? (ok("Already logged in."), setTimeout(close, 900))
            : lookup();
        }
        showCap(r.captcha_image_base64);
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
    try {
      await checkFetcher();
      const st = await api("/api/docs/tngis/status");
      if (!st.configured)
        return err(
          "Add GIS_MOBILE and GIS_PASSWORD (your GI Viewer login) to fetcher/.env and restart the fetcher.",
        );
      st.logged_in && !opts.loginOnly ? lookup() : login();
    } catch (e) {
      err(e.message);
    }
  }
  // Small badge at the top: shows whether TNGIS is logged in; click to log in (one captcha per session)
  function setTngisBadge(on) {
    let b = $("tngisBadge");
    if (!b) {
      b = document.createElement("button");
      b.id = "tngisBadge";
      b.type = "button";
      b.style.cssText =
        "position:fixed;right:16px;bottom:16px;z-index:50;padding:8px 14px;border:1px solid var(--line,#ccc);background:var(--surface,#fff);color:var(--ink,#111);font:13px/1.3 Helvetica,Arial,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12)";
      b.onclick = () => {
        if (b.dataset.on !== "1") openTngis({ loginOnly: true });
      };
      document.body.appendChild(b);
    }
    b.dataset.on = on ? "1" : "0";
    b.textContent = on
      ? "TNGIS GI Viewer: logged in ✓"
      : "Log in to TNGIS GI Viewer (Patta without OTP)";
    b.style.borderColor = on ? "var(--line,#ccc)" : "var(--blue,#2b4cdb)";
  }
  async function tngisOnLoad() {
    try {
      const st = await api("/api/docs/tngis/status");
      if (!st.configured) return; // no GI Viewer login in .env: stay quiet
      setTngisBadge(!!st.logged_in);
      if (!st.logged_in) {
        let asked = false;
        try {
          asked = sessionStorage.getItem("pc_tngis_asked") === "1";
        } catch (e) {
          /* off */
        }
        if (!asked) {
          try {
            sessionStorage.setItem("pc_tngis_asked", "1");
          } catch (e) {
            /* off */
          }
          openTngis({ loginOnly: true });
        }
      }
    } catch (e) {
      /* fetcher not running: nothing to show */
    }
  }
  const fileUrl = (f) =>
    f && f.file ? `/api/docs/tngis/file/${enc(f.file)}` : "";
  function saveTngis(p, r) {
    const F = factsFor(p),
      when = new Date().toISOString(),
      info = r.info || {};
    const rows = r.owners || [];
    const head = (rows[0] || []).map((c) => String(c).toLowerCase());
    const oc = head.findIndex((c) => /owner|உரிமையாளர்/.test(c));
    const names = rows
      .slice(oc >= 0 ? 1 : 0)
      .map((rw) => rw[oc >= 0 ? oc : 1])
      .filter(Boolean);
    const fields = {};
    if (names.length) fields["Owner(s)"] = names.join("; ");
    (r.land_details_rows || []).forEach((rw) => {
      if (rw.length === 2 && rw[0] && rw[1]) fields[rw[0]] = rw[1];
    });
    if (info.ulpin) fields["ULPIN"] = info.ulpin;
    F.patta = {
      source: "tngis",
      when,
      fields,
      rows,
      surveys: info.survey
        ? [
            info.survey +
              (info.subdiv && info.subdiv !== "-" ? "/" + info.subdiv : ""),
          ]
        : [],
      view_url: fileUrl(r.patta_view),
    };
    if (r.fmb) F.fmb = { when, pdf_url: fileUrl(r.fmb), source: "tngis" };
    F.tngis = {
      when,
      info,
      guideline: r.guideline_text || "",
      land: r.land || {},
      land_details: r.land_details_rows || [],
      facilities: r.facilities || null,
    };
    rememberSub(p, info.subdiv);
    persist(p);
  }
  function renderTngis(r) {
    const i = r.info || {};
    let h = `<table class="dtab">${[
      ["ULPIN", i.ulpin],
      [
        "Survey / sub-division",
        (i.survey || "") + (i.subdiv ? " / " + i.subdiv : ""),
      ],
      [
        "Village",
        (i.village || "") + (i.village_ta ? " · " + i.village_ta : ""),
      ],
      ["Village LGD code", i.lgd],
    ]
      .filter((x) => x[1])
      .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
      .join("")}</table>`;
    if (i.survey_mismatch)
      h += `<div class="dstatus"><span class="derr">The GI Viewer opened survey ${esc(i.survey)}, not the one on our map. Check you have the right plot.</span></div>`;
    const ow = r.owners || [];
    if (ow.length)
      h += `<table class="dtab">${ow.map((rw, n) => `<tr>${rw.map((c) => (n === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join("")}</tr>`).join("")}</table>`;
    else if (r.patta_error)
      h += `<div class="dhint">${esc(r.patta_error)}</div>`;
    if ((r.land_details_rows || []).length)
      h += `<table class="dtab">${r.land_details_rows.map((rw) => `<tr>${rw.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;
    if (r.guideline_text)
      h += `<div class="dhint"><b>Guideline value:</b> ${esc(r.guideline_text.replace(/\s+/g, " ").slice(0, 300))}</div>`;
    else if (r.guideline_error)
      h += `<div class="dhint">Guideline value: ${esc(r.guideline_error)} <a href="#" onclick="event.preventDefault();Docs.openGuideline()">Get it from tnreginet instead</a></div>`;
    if (r.guideline_file)
      h += `<a class="dbtn link" href="${esc(fileUrl(r.guideline_file))}" target="_blank">Guideline value (file)</a>`;
    const fac = Object.entries(r.facilities || {}).filter(([, v]) => v.length);
    if (fac.length)
      h += `<details open><summary>Nearby government facilities (${fac.length} categories, ${fac.reduce((n, [, v]) => n + v.length, 0)} places)</summary><table class="dtab">${fac
        .map(
          ([k, v]) =>
            `<tr><th>${esc(k)}</th><td>${v.map((x, i) => `${i + 1}. ${esc(x.name)} · <b>${x.km} km</b>`).join("<br>")}</td></tr>`,
        )
        .join("")}</table></details>`;
    else if (r.facilities_error)
      h += `<div class="dhint">${esc(r.facilities_error)}</div>`;
    h += `<div class="ecbtns">${r.patta_view ? `<a class="dbtn link" href="${esc(fileUrl(r.patta_view))}" target="_blank">Patta view</a>` : ""}
      ${r.fmb ? `<a class="dbtn link" href="${esc(fileUrl(r.fmb))}" target="_blank">FMB sketch</a>` : ""}</div>`;
    return (
      h +
      `<div class="dhint">Owner details shown for this request only. Confirm against the official extract before acting.</div>`
    );
  }

  // =================== Guideline value (tnreginet, no captcha) – used when TNGIS G-Value fails ===================
  async function openGuideline(opts = {}) {
    const p = getParcel();
    if (!p) return;
    const F = factsFor(p),
      E = F.ec || {};
    open(
      "Guideline value",
      `${parcelLine(p)}
      ${opts.forReport ? `<div class="rprun"><b>${esc(stepLabel())} · Guideline value</b> From tnreginet – no captcha. <a href="#" id="xSkip">Skip this step</a></div>` : ""}
      <div id="docStatus" class="dstatus"></div><div id="xResult"></div>`,
    );
    if ($("xSkip"))
      $("xSkip").onclick = (ev) => {
        ev.preventDefault();
        nextStep();
      };
    busy(
      true,
      "Reading the guideline value from tnreginet (Registration Department)… (about 30 s)",
    );
    try {
      await checkFetcher();
      const r = await api("/api/docs/guideline/lookup", {
        survey_no: p.survey_no,
        sub_division: subFor(p),
        district: p.district,
        village: p.village,
        reg_district: E.reg_district || "",
        sro: E.sro || "",
        reg_village: E.reg_village || "",
      });
      busy(false);
      F.guideline = { when: new Date().toISOString(), ...r };
      persist(p);
      $("xResult").innerHTML =
        renderGuideline(r) + `<div class="ecbtns">${reportBtn()}</div>`;
      r.status === "success"
        ? ok(`Guideline value from tnreginet · ${new Date().toLocaleString()}`)
        : err(r.message || "No guideline value listed for this survey.");
    } catch (e) {
      busy(false);
      err(e.message);
    }
    if (opts.forReport && chain) setTimeout(() => nextStep(), 1500);
  }
  function renderGuideline(r) {
    if (!r || r.status !== "success")
      return `<div class="dhint">${esc(r?.message || "No guideline value found.")}</div>`;
    const b = r.best || {};
    return `<table class="dtab"><tr><th>Survey / sub-div</th><td>${esc(b.survey)}${r.exact_subdiv ? "" : " <small>(closest row – sub-division not listed separately)</small>"}</td></tr>
      <tr><th>Guideline value</th><td>${esc(b.value_british)}${b.value_metric ? " · " + esc(b.value_metric) : ""}</td></tr>
      <tr><th>Land classification</th><td>${esc(b.classification)}</td></tr><tr><th>Effective from</th><td>${esc(b.effective_from)}</td></tr>
      <tr><th>Registration office</th><td>${esc(r.place?.sro)} SRO · ${esc(r.place?.reg_village)}</td></tr></table>
      ${(r.rows || []).length > 1 ? `<details><summary>All ${r.rows.length} rows for survey ${esc(b.survey?.split("/")[0])}</summary><table class="dtab">${r.rows.map((x) => `<tr><td>${esc(x.survey)}</td><td>${esc(x.value_british)}</td><td>${esc(x.classification)}</td><td>${esc(x.effective_from)}</td></tr>`).join("")}</table></details>` : ""}`;
  }

  // =================== Waqf land (tnwb.tn.gov.in, captcha typed by the person) ===================
  async function openWaqf(opts = {}) {
    const p = getParcel();
    if (!p) return;
    const rc = p.rev_codes || {};
    open(
      "Waqf land check",
      `${parcelLine(p)}
      ${
        opts.forReport
          ? `<div class="rprun"><b>${esc(stepLabel())} · Waqf Board lands</b> Type the captcha; the next step starts by itself.
        <a href="#" id="xSkip">Skip this step</a></div>`
          : ""
      }
      <div class="dhint">Searches the Tamil Nadu Waqf Board's Waqf Lands List for this survey number in this village.</div>
      <div id="wCap" class="drow"><span class="spin"></span> Opening tnwb.tn.gov.in…</div>
      <div id="docStatus" class="dstatus"></div><div id="xResult"></div>`,
    );
    if ($("xSkip"))
      $("xSkip").onclick = (ev) => {
        ev.preventDefault();
        nextStep();
      };
    let sid = null;
    const showCap = (img) => {
      $("wCap").innerHTML =
        `<img src="${esc(img)}" alt="captcha" style="height:44px;border:1px solid var(--line);background:#fff">
        <a href="#" id="wNew" class="dhint">new captcha</a>
        <label>Captcha<input id="wTxt" autocomplete="off" maxlength="8" style="width:120px"></label>
        <button class="dbtn" id="wGo">Search Waqf lands</button>`;
      $("wTxt").focus();
      $("wTxt").onkeydown = (e) => {
        if (e.key === "Enter") $("wGo").click();
      };
      $("wNew").onclick = async (ev) => {
        ev.preventDefault();
        try {
          showCap(
            (await api("/api/docs/waqf/captcha", { session_id: sid }))
              .captcha_image_base64,
          );
        } catch (e) {
          err(e.message);
        }
      };
      $("wGo").onclick = async () => {
        const txt = $("wTxt").value.trim();
        if (!txt) return err("Type the captcha.");
        busy(
          true,
          "Searching the Waqf Lands List and reading each institution's lands… (can take a minute)",
        );
        try {
          const r = await api("/api/docs/waqf/search", {
            session_id: sid,
            captcha_text: txt,
          });
          busy(false);
          if (r.status === "captcha_wrong") {
            err(r.message);
            return showCap(r.captcha_image_base64);
          }
          $("wCap").innerHTML = "";
          factsFor(p).waqf = { when: new Date().toISOString(), ...r };
          setWaqfTile(r);
          $("xResult").innerHTML =
            renderWaqf(r) + `<div class="ecbtns">${reportBtn()}</div>`;
          ok(`Checked on tnwb.tn.gov.in · ${new Date().toLocaleString()}`);
          if (opts.forReport && chain) {
            $("docStatus").innerHTML =
              `<span class="dok">Waqf check done. Next step…</span>`;
            setTimeout(() => nextStep(), 1200);
          }
        } catch (e) {
          busy(false);
          err(e.message);
        }
      };
    };
    try {
      await checkFetcher();
      const r = await api("/api/docs/waqf/start", {
        district: p.district,
        taluk: p.taluk,
        village: p.village,
        district_code: rc.district || "",
        taluk_code: rc.taluk || "",
        village_code: rc.village || "",
        survey_no: p.survey_no,
        sub_division: p.subdiv || "",
      });
      sid = r.session_id;
      showCap(r.captcha_image_base64);
    } catch (e) {
      $("wCap").innerHTML = "";
      err(e.message);
    }
  }
  function setWaqfTile(r) {
    const t = $("actWaqf");
    if (!t) return;
    t.className = `act ready on ${r.status === "waqf" ? "bad" : r.status === "check" ? "warn" : ""}`;
    if ($("actWaqfTxt"))
      $("actWaqfTxt").textContent =
        r.status === "waqf"
          ? "Waqf land!"
          : r.status === "check"
            ? "Waqf: check"
            : "Not Waqf-listed";
  }
  function renderWaqf(r) {
    const row = (
      m,
    ) => `<tr><td>${esc(m.waqf_name_en || m.waqf_name)}<br><small>ID ${esc(m.waqf_id)}</small></td><td>${esc(m.village || m.town)}</td>
      <td>${esc(m.survey)}${m.subdiv ? "/" + esc(m.subdiv) : ""}</td><td>${esc(m.extent)}</td><td>${esc(m.why || "")}</td></tr>`;
    const tbl = (list) =>
      `<table class="dtab"><tr><th>Waqf institution</th><th>Village / town</th><th>Survey</th><th>Extent</th><th></th></tr>${list.map(row).join("")}</table>`;
    const scope = `${r.institutions_checked} of ${r.institutions_found} Waqf institution(s) in this ${esc(r.scope)} checked, ${r.land_rows_read} land entries read`;
    if (r.status === "waqf")
      return (
        `<div class="loanbox bad"><b>This survey is listed as Waqf land</b><div class="m">${scope}. Waqf land cannot be sold; confirm with the Waqf Board.</div></div>` +
        tbl(r.matches)
      );
    if (r.status === "check")
      return (
        `<div class="loanbox"><b>Possible match – check</b><div class="m">${scope}.</div></div>` +
        tbl(r.check)
      );
    return `<div class="loanbox good"><b>Not in the Waqf Lands List</b><div class="m">${scope}. No entry for survey ${esc(r.searched?.survey_no)} in ${esc(r.searched?.village)}.${r.capped ? " Only the first institutions were checked – the list was long." : ""}</div></div>`;
  }

  // A-Register: land type (private / government / temple / water body)
  const AREG_TXT = {
    restricted: "Restricted land",
    private: "Private (ryotwari)",
    check: "Check land type",
    unknown: "Land type unclear",
  };
  function setAregTile(L) {
    const t = $("actAReg");
    if (!t) return;
    t.className = `act ready on ${L.verdict === "restricted" ? "bad" : L.verdict === "private" ? "good" : ""}`;
    if ($("actARegTxt"))
      $("actARegTxt").textContent = AREG_TXT[L.verdict] || "A-Register";
  }
  function renderAreg(r, sid) {
    const L = r.land || {};
    const head =
      L.verdict === "restricted"
        ? `<div class="loanbox bad"><b>Flag: ${esc((L.labels || []).filter((_, i) => ["temple", "water_body", "poramboke", "government", "burial", "road"].includes(L.flags[i])).join(", "))}</b>
          <div class="m">This kind of land usually cannot be sold privately. Open the extract below and confirm before going further.</div></div>`
        : L.verdict === "private"
          ? `<div class="loanbox good"><b>Private (ryotwari) land</b><div class="m">No temple, water-body or poramboke words found in the extract.${(L.labels || []).length ? " Also noted: " + esc(L.labels.join(", ")) + "." : ""}</div></div>`
          : `<div class="loanbox"><b>${esc(AREG_TXT[L.verdict] || "Land type unclear")}</b><div class="m">${(L.labels || []).length ? esc(L.labels.join(", ")) + ". " : ""}Read the extract below to confirm the land classification.</div></div>`;
    const words = Object.entries(L.words || {})
      .map(([k, v]) => `${esc(k)}: ${esc(v.join(", "))}`)
      .join(" · ");
    return (
      head +
      (words ? `<div class="dhint">Words found: ${words}</div>` : "") +
      renderPatta({ ...r, pdf_available: false }, sid) +
      (r.pdf_available
        ? `<a class="dbtn link" href="/api/docs/areg/download/${enc(sid)}" target="_blank">Open A-Register extract (PDF)</a>`
        : "") +
      `<div class="ecbtns">${reportBtn()}</div>`
    );
  }

  // =================== EC (tnreginet.gov.in, captcha) ===================
  // Results per plot, used by the land report (report.js)
  const FACTS = {};
  // ---- Saved records: every fetched document is kept in this browser for 30 days, per survey,
  // so the same plot never costs another OTP / captcha. Stays on this computer only.
  const CACHE_KEY = "pc_saved_records_v1",
    CACHE_DAYS = 30,
    CACHE_MAX = 300;
  const KEEP = [
    "ec",
    "loans",
    "patta",
    "areg",
    "tslr",
    "waqf",
    "fmb",
    "subdiv_used",
  ];
  const plotKey = (p) =>
    [p.district, p.taluk, p.village, p.survey_no]
      .map((x) =>
        String(x || "")
          .trim()
          .toLowerCase(),
      )
      .join("|");
  const readCache = () => {
    try {
      return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    } catch (e) {
      return {};
    }
  };
  const writeCache = (c) => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) {
      /* storage full / off */
    }
  };
  function loadSaved(p) {
    const hit = readCache()[plotKey(p)];
    if (!hit || Date.now() - hit.saved > CACHE_DAYS * 864e5) return {};
    return { ...hit.facts, _saved: hit.saved };
  }
  function persist(p) {
    if (!p || !p.id || !p.survey_no || !FACTS[p.id]) return;
    const f = {};
    KEEP.forEach((k) => {
      if (FACTS[p.id][k] !== undefined) f[k] = FACTS[p.id][k];
    });
    if (!Object.keys(f).length) return;
    const c = readCache();
    c[plotKey(p)] = { saved: Date.now(), facts: f };
    const keys = Object.keys(c)
      .filter((k) => Date.now() - c[k].saved <= CACHE_DAYS * 864e5)
      .sort((a, b) => c[b].saved - c[a].saved)
      .slice(0, CACHE_MAX); // drop old / extra entries
    writeCache(Object.fromEntries(keys.map((k) => [k, c[k]])));
  }
  function forget(p) {
    const c = readCache();
    delete c[plotKey(p)];
    writeCache(c);
    delete FACTS[p.id];
  }
  const factsFor = (p) =>
    p ? (FACTS[p.id] = FACTS[p.id] || loadSaved(p)) : {};
  const reportBtn = () =>
    `<button class="dbtn" onclick="Docs.openReport()">Prepare land report</button>`;
  const openReport = () => {
    closeByUser();
    LandReport.open({ force: true });
  };

  function setLoanTile(cls, text) {
    const t = $("actLoan");
    if (!t) return;
    t.className = `act ready on ${cls}`;
    $("actLoanTxt").textContent = text;
  }

  async function checkLoans(url) {
    const box = $("eLoans");
    if (!box) return;
    try {
      const r = await api(url);
      ecFacts().loans = r;
      const open = r.open_loans || 0,
        loans = r.loans || [],
        all = r.entries || [];
      if (!ecTarget)
        setLoanTile(
          open ? "bad" : "good",
          open ? `${open} open loan${open > 1 ? "s" : ""}` : "No open loans",
        );
      const row = (
        e,
      ) => `<tr><td>${esc(e.doc_no)}</td><td>${esc(e.date)}</td><td>${esc(e.nature)}</td>
        <td>${esc(e.claimant || "")}</td><td>${e.amount ? "₹" + esc(e.amount) : ""}</td>
        <td class="${esc(e.status || "")}">${e.status === "open" ? "OPEN" : e.status === "closed" ? "closed by " + esc(e.closed_by.join(", ")) : ""}</td></tr>`;
      box.innerHTML =
        `<div class="loanbox ${open ? "bad" : "good"}"><b>${esc(r.verdict)}</b>
          <div class="m">Read by ${esc(aiLabel(r.method))}${r.note ? " · " + esc(r.note) : ""}.
          A loan counts as closed only when a receipt/release in this EC names its document number.
          Loans registered before the EC period, or not registered at all, won't show.</div></div>` +
        (loans.length
          ? `<table class="dtab ltab"><tr><th>Doc no</th><th>Date</th><th>Type</th><th>Lender</th><th>Amount</th><th>Status</th></tr>${loans.map(row).join("")}</table>`
          : "") +
        (r.unmatched_closers?.length
          ? `<div class="dhint">Receipts/releases that name no loan in this EC (they may close an older loan): ${esc(r.unmatched_closers.join(", "))}</div>`
          : "") +
        `<div class="ecbtns">${reportBtn()}</div>` +
        (all.length
          ? `<details><summary>All ${all.length} documents in this EC</summary><table class="dtab"><tr><th>Doc no</th><th>Date</th><th>Type</th><th>Kind</th></tr>${all.map((e) => `<tr><td>${esc(e.doc_no)}</td><td>${esc(e.date)}</td><td>${esc(e.nature)}</td><td>${esc(e.kind)}</td></tr>`).join("")}</table></details>`
          : "");
    } catch (e) {
      box.innerHTML = `<div class="dstatus err">Loan check failed: ${esc(e.message)}</div><div class="ecbtns">${reportBtn()}</div>`;
    }
    finishForReport();
  }

  // "Run fully" mode: when the land report started this EC dialog, open the report by itself
  // as soon as the EC and the loan check are done.
  let reportAfterEC = false;
  // ecTarget: set when the EC is fetched for a plot that is NOT on the map (from an uploaded Patta).
  let ecTarget = null;
  const ecFacts = () => (ecTarget ? ecTarget.facts : factsFor(getParcel()));
  const reportOpts = () =>
    ecTarget
      ? { force: true, parcel: ecTarget.parcel, facts: ecTarget.facts }
      : { force: true };
  // ---- Land report "run fully": EC + loans (captcha), then Patta (OTP), then the report.
  // Road widening is part of the plot on the map, so it needs no step. Each step can be skipped.
  const ecDone = (F, p) =>
    F.ec &&
    F.loans &&
    (F.ec.source === "upload" ||
      String(F.ec.survey).trim() === String(p.survey_no).trim());
  let chain = null; // { steps: ["ec", "patta", "areg"], i }
  // Town plots use the TSLR instead of Patta + A-Register. Chennai is all urban; add other towns here.
  const URBAN_DISTRICTS = /chennai/i;
  const isUrban = (p) => URBAN_DISTRICTS.test(p.district || "");
  const stepLabel = () =>
    chain
      ? `Land report · step ${chain.i + 1} of ${chain.steps.length}`
      : "Land report";
  // Land report: first ask which online checks to run. eservices checks (OTP) start OFF –
  // eservices limits OTPs per number and is often slow. The choice is remembered.
  const RUN_KEY = "pc_report_steps";
  const STEP_INFO = {
    ec: ["EC + loan check", "tnreginet.gov.in", "captcha", true],
    tngis: [
      "Patta + FMB + ULPIN (TNGIS GI Viewer)",
      "tngis.tn.gov.in",
      "login captcha once, no OTP",
      true,
    ],
    gv: [
      "Guideline value + registration cost",
      "tnreginet.gov.in (used if TNGIS has none)",
      "nothing to type",
      true,
    ],
    waqf: ["Waqf Board lands", "tnwb.tn.gov.in", "captcha", true],
    patta: ["Patta / Chitta (owner, extent)", "eservices", "OTP", false],
    areg: [
      "A-Register (temple / water body / poramboke)",
      "eservices",
      "OTP",
      false,
    ],
    tslr: ["TSLR (town land record)", "eservices", "OTP", false],
  };
  function runReport() {
    const p = getParcel();
    if (!p) return alert("Click a plot on the map first.");
    const F = factsFor(p),
      urban = isUrban(p);
    const done = {
      ec: ecDone(F, p),
      waqf: !!F.waqf,
      patta: !!F.patta,
      areg: !!F.areg,
      tslr: !!(F.tslr || (urban && F.patta)),
      tngis: !!F.tngis,
      gv: !!(F.guideline?.status === "success" || F.tngis?.guideline),
    };
    const offered = urban
      ? ["ec", "tngis", "gv", "tslr", "waqf"]
      : ["ec", "tngis", "gv", "patta", "areg", "waqf"];
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(RUN_KEY) || "{}");
    } catch (e) {
      /* storage off */
    }
    const on = (k) => (k in saved ? saved[k] : STEP_INFO[k][3]);
    open(
      "Land report – what to fetch",
      `${parcelLine(p)}
      <div class="dhint">Instant, from the map (always included): survey details, road widening, water body, groundwater, HT power line, burial ground.</div>
      <div class="rprun"><b>Online checks</b> Untick anything you don't want now. Each one asks you for a captcha or an OTP.
        <div style="margin-top:8px">${offered
          .map((k) => {
            const [name, site, step] = STEP_INFO[k];
            return `<label class="inl" style="display:flex;gap:8px;align-items:center;margin:6px 0">
            <input type="checkbox" class="runpick" data-k="${k}" ${done[k] ? "checked disabled" : on(k) ? "checked" : ""}>
            <span><b>${esc(name)}</b> · ${esc(site)} · ${esc(step)}${done[k] ? ` <span class="dok">${F._saved ? "saved " + new Date(F._saved).toLocaleDateString() : "already fetched"}</span>` : ""}</span></label>`;
          })
          .join("")}</div>
        ${F._saved ? `<div class="dhint">Records for this survey were saved on ${esc(new Date(F._saved).toLocaleString())} and are reused (no new OTP). <a href="#" id="runForget">Forget them and fetch fresh</a></div>` : ""}
        <div class="dhint">eservices (Patta, A-Register, TSLR) allows only a few OTPs per mobile number a day. You can also upload a Patta you already have with “Upload EC / Patta”.</div></div>
      <div class="ecbtns"><button class="dbtn" id="runGo">Start</button>
        <button class="dbtn link" id="runNow">Make the report now with what we have</button></div>
      <div id="docStatus" class="dstatus"></div>`,
    );
    $("runNow").onclick = () => {
      chain = null;
      close();
      LandReport.open({ force: true });
    };
    if ($("runForget"))
      $("runForget").onclick = (ev) => {
        ev.preventDefault();
        forget(p);
        runReport();
      };
    $("runGo").onclick = () => {
      const pick = {};
      document.querySelectorAll(".runpick").forEach((c) => {
        if (!c.disabled) pick[c.dataset.k] = c.checked;
      });
      try {
        localStorage.setItem(RUN_KEY, JSON.stringify({ ...saved, ...pick }));
      } catch (e) {
        /* storage off */
      }
      const steps = offered.filter((k) => !done[k] && pick[k]);
      chain = { steps, i: -1 };
      nextStep();
    };
  }
  function nextStep() {
    if (!chain) {
      close();
      LandReport.open({ force: true });
      return;
    }
    chain.i++;
    const step = chain.steps[chain.i];
    if (!step) {
      chain = null;
      close();
      LandReport.open({ force: true });
      return;
    }
    close();
    if (step === "ec") openEC({ forReport: true });
    else if (step === "tslr") openTslr({ forReport: true });
    else if (step === "waqf") openWaqf({ forReport: true });
    else if (step === "tngis") openTngis({ forReport: true });
    else if (step === "gv") {
      // skip if TNGIS already gave the value
      const F = factsFor(getParcel());
      if (F.tngis?.guideline) return nextStep();
      openGuideline({ forReport: true });
    } else openEservices(step, { forReport: true });
  }

  const finishForReport = () => {
    if (!reportAfterEC) return;
    reportAfterEC = false;
    if (chain && !ecTarget) {
      const st = $("docStatus");
      if (st) st.textContent = "EC and loans done. Next step…";
      setTimeout(nextStep, 900);
      return;
    }
    const st = $("docStatus");
    if (st) st.textContent = "EC and loans done. Opening the land report…";
    setTimeout(() => {
      close();
      LandReport.open(reportOpts());
    }, 900);
  };

  async function openEC(opts = {}) {
    const p = opts.parcel || getParcel();
    if (!p) return;
    ecTarget = opts.parcel
      ? { parcel: opts.parcel, facts: opts.facts || {} }
      : null;
    reportAfterEC = !!opts.forReport;
    const today = new Date(),
      from = new Date(today.getFullYear() - EC_YEARS_BACK, 0, 1);
    const iso = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    open(
      "Encumbrance Certificate (EC)",
      `${parcelLine(p)}
      <div class="dgrid4">
        <label>Zone<select id="eZ"></select></label>
        <label>Reg. district<select id="eD"></select></label>
        <label>SRO<select id="eS"></select></label>
        <label>Village<select id="eV"></select></label>
      </div>
      ${
        opts.forReport
          ? `<div class="rprun"><b>${esc(chain && !opts.parcel ? stepLabel() + " · EC" : "Land report")}</b> Type the captcha when it appears. The EC and loan check run, then the report opens by itself.
        <a href="#" id="eSkip">Skip the EC and open the report now</a></div>`
          : ""
      }
      <div class="dhint" id="eHint">SRO = registration office. It is often not the one named after the taluk.</div>
      <div id="eAlt"></div>
      <div class="dgrid4">
        <label>From<input type="date" id="eF" value="${iso(from)}"></label>
        <label>To<input type="date" id="eT" value="${iso(new Date(today.getTime() - 864e5))}"></label>
        <label>Survey no<input id="eSv" value="${esc(p.survey_no)}"></label>
        <label>Sub-div<input id="eSd" value="${esc(subFor(p))}" placeholder="if any"></label>
      </div>
      <button class="dbtn" id="eGo">Get captcha</button>
      <div id="eCapBox" style="display:none" class="drow">
        <img id="eCap" alt="captcha"><label>Captcha<input id="eCapTxt" autocomplete="off"></label>
        <button class="dbtn" id="eCapGo">Submit</button></div>
      <div id="docStatus" class="dstatus"></div><div id="eResult"></div>`,
    );

    let H = [];
    const loadVillages = async (wantCode, wantName) => {
      const z = picked($("eZ")),
        d = picked($("eD")),
        s = picked($("eS"));
      fill($("eV"), []);
      if (!z || !d || !s) return;
      busy(
        true,
        "Loading villages for this SRO (first time opens the portal, ~30 s)…",
      );
      try {
        const list = toList(
          await api(
            `/api/docs/ec/villages?zone=${enc(z.value)}&district=${enc(d.value)}&sro=${enc(s.value)}`,
          ),
        );
        fill($("eV"), list, pick(list, wantCode, wantName ?? p.village));
        busy(false);
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
    // select zone/district/SRO/village by fetcher codes (used by the village->SRO lookup)
    const selectCodes = async (m) => {
      const z = H.find((o) => o.value === m.zone_code);
      fill($("eZ"), H, z);
      const D = z?.children || [];
      const d = D.find((o) => o.value === m.district_code);
      fill($("eD"), D, d);
      const S = d?.children || [];
      const s = S.find((o) => o.value === m.sro_code);
      fill($("eS"), S, s);
      await loadVillages(m.village_code, m.village);
    };
    $("eZ").onchange = () => {
      fill($("eD"), picked($("eZ"))?.children || []);
      fill($("eS"), []);
      fill($("eV"), []);
    };
    $("eD").onchange = () => {
      fill($("eS"), picked($("eD"))?.children || []);
      fill($("eV"), []);
    };
    $("eS").onchange = () => loadVillages(null, p.village);
    if ($("eSkip"))
      $("eSkip").onclick = (ev) => {
        ev.preventDefault();
        reportAfterEC = false;
        if (chain && !ecTarget) return nextStep(); // run fully: go on to the Patta
        close();
        LandReport.open(reportOpts());
      };
    let found = null;

    try {
      busy(true, "Finding the registration office for this village…");
      await checkFetcher();
      H = await hierarchy("ec");
      fill($("eZ"), H);
      found = null;
      try {
        const r = await api(
          `/api/docs/ec/find-village?name=${enc(p.village)}&district_hint=${enc(p.district)}`,
        );
        const ms = (r.matches || [])
          .filter((m) => m.in_hint_district)
          .sort(
            (a, b) =>
              b.score - a.score ||
              (b.sro_code.endsWith(":1") ? 1 : 0) -
                (a.sro_code.endsWith(":1") ? 1 : 0),
          );
        if (ms.length && ms[0].score >= 0.95) found = ms[0];
        const alts = ms.filter((m) => m !== found).slice(0, 4);
        if (alts.length) {
          $("eAlt").innerHTML =
            `<div class="dhint">Other possible matches: ${alts
              .map(
                (m, i) =>
                  `<a href="#" data-i="${i}" class="ealt">${esc(m.village)} · ${esc(m.sro)} SRO</a>`,
              )
              .join(" · ")}</div>`;
          $("eAlt")
            .querySelectorAll(".ealt")
            .forEach(
              (a) =>
                (a.onclick = (ev) => {
                  ev.preventDefault();
                  selectCodes(alts[+a.dataset.i]);
                }),
            );
        }
      } catch (e) {
        /* older fetcher without /find-village: fall back to name guessing */
      }
      busy(false);
      if (found) {
        $("eHint").innerHTML =
          `Registered at <b>${esc(found.sro)}</b> SRO (${esc(found.district)}) as “${esc(found.village)}”. Check before searching.`;
        await selectCodes(found);
      } else {
        let zone = null,
          dist = null;
        H.forEach((z) => {
          const d = bestByName(z.children, p.district);
          if (
            d &&
            (!dist || sim(d.label, p.district) > sim(dist.label, p.district))
          ) {
            zone = z;
            dist = d;
          }
        });
        fill($("eZ"), H, zone);
        fill($("eD"), zone?.children || [], dist);
        fill(
          $("eS"),
          dist?.children || [],
          bestByName(dist?.children || [], p.taluk),
        );
        $("eHint").innerHTML =
          "Couldn't find this village in the SRO lists. Pick the SRO, then the village.";
        await loadVillages(null, p.village);
      }
    } catch (e) {
      busy(false);
      err(e.message);
    }

    // If we are sure of the SRO and village, start filling TNREGINET right away:
    // the person only has to type the captcha.
    const autoStart = !!found && !!$("eSv").value.trim();
    let sid = null;
    const showCaptcha = (b64) => {
      $("eCap").src = "data:image/png;base64," + b64;
      $("eCapBox").style.display = "";
      $("eCapTxt").value = "";
      $("eCapTxt").focus();
    };
    $("eGo").onclick = async () => {
      const z = picked($("eZ")),
        d = picked($("eD")),
        s = picked($("eS")),
        v = picked($("eV"));
      if (!z || !d || !s || !v)
        return err("Choose zone, district, SRO and village.");
      if (!$("eSv").value.trim()) return err("Enter the survey number.");
      $("eResult").innerHTML = "";
      $("eGo").disabled = true;
      busy(
        true,
        "Opening tnreginet.gov.in and filling the EC form… (up to a minute)",
      );
      try {
        const r = await api("/api/docs/ec/start-search", {
          search_mode: "survey",
          zone: z.label,
          district: d.label,
          sro: s.label,
          village: v.label,
          zone_code: z.value,
          district_code: d.value,
          sro_code: s.value,
          village_code: v.value,
          ec_start_date: $("eF").value,
          ec_end_date: $("eT").value,
          survey_no: $("eSv").value.trim(),
          sub_division: $("eSd").value.trim(),
        });
        sid = r.session_id;
        busy(false);
        $("eGo").disabled = true;
        showCaptcha(r.captcha_image_base64);
        if (r.ec_start_date) $("eF").value = r.ec_start_date;
        if (r.ec_end_date) $("eT").value = r.ec_end_date;
        $("docStatus").textContent = "Type the characters shown in the image.";
      } catch (e) {
        busy(false);
        $("eGo").disabled = false;
        err(e.message);
      }
    };
    $("eCapGo").onclick = async () => {
      const t = $("eCapTxt").value.trim();
      if (!t) return err("Type the captcha.");
      busy(true, "Searching EC on TNREGINET… (up to a minute)");
      try {
        const r = await api("/api/docs/ec/submit-captcha", {
          session_id: sid,
          captcha_text: t,
        });
        busy(false);
        if (r.ec_start_date) $("eF").value = r.ec_start_date;
        if (r.ec_end_date) $("eT").value = r.ec_end_date;
        if (r.status === "retry") {
          showCaptcha(r.captcha_image_base64);
          $("eGo").disabled = true;
          return err(r.message || "Captcha incorrect. Try again.");
        }
        if (r.status === "too_many") {
          // TNREGINET: more than 200 entries -> it only emails the EC
          $("eGo").disabled = false;
          $("eGo").textContent = "Get captcha";
          $("eCapBox").style.display = "none";
          const subMissing = !$("eSd").value.trim();
          $("eResult").innerHTML =
            `<div class="loanbox"><b>This EC is too big to show on screen</b>
              <div class="m">TNREGINET says: “${esc(r.message)}”. It means survey ${esc($("eSv").value)} has more than 200 registered entries in this period, so the site only emails the PDF.</div></div>
            <div class="rprun"><b>Ways to get it</b>
              <ol style="margin:6px 0 0 18px">
                ${subMissing ? `<li><b>Add the sub-division</b> (from the Patta or FMB) and search again. This usually brings it under 200.</li>` : ""}
                <li><b>Search a shorter period</b>, e.g. the last 13 years. <a href="#" id="eShort">Set the last 13 years</a></li>
                <li><b>Get the full EC by email</b>: search the same survey on tnreginet.gov.in yourself, enter your email when asked, then upload the PDF here with <a href="#" id="eUp">Upload EC / Patta</a>. The loan check runs on it the same way.</li>
              </ol></div>`;
          if (subMissing) $("eSd").focus();
          $("eShort").onclick = (ev) => {
            ev.preventDefault();
            const d = new Date();
            d.setFullYear(d.getFullYear() - 13);
            $("eF").value = iso(d);
            ok("Period set to the last 13 years. Press Get captcha.");
          };
          $("eUp").onclick = (ev) => {
            ev.preventDefault();
            closeByUser();
            openUpload();
          };
          return err(
            "TNREGINET won't show more than 200 entries on screen. See the options below.",
          );
        }
        if (r.status !== "success") {
          $("eGo").disabled = false;
          return err(r.message || "EC fetch failed. Start again.");
        }
        $("eGo").disabled = false;
        $("eGo").textContent = "Search again";
        if (!opts.parcel) rememberSub(p, $("eSd").value);
        Object.assign(ecFacts(), {
          ec: {
            when: new Date().toISOString(),
            nil: !!r.nil,
            pdf: !!r.pdf,
            download_url: r.download_url || "",
            message: r.message || "",
            zone: picked($("eZ"))?.label || "",
            reg_district: picked($("eD"))?.label || "",
            sro: picked($("eS"))?.label || "",
            reg_village: picked($("eV"))?.label || "",
            from: $("eF").value,
            to: $("eT").value,
            survey: $("eSv").value.trim(),
            subdiv: $("eSd").value.trim(),
          },
        });
        if (r.nil)
          ecFacts().loans = {
            verdict: "No documents registered in the EC period.",
            open_loans: 0,
            loans: [],
            entries: [],
            method: "nil EC",
            unmatched_closers: [],
          };
        $("eCapBox").style.display = "none";
        const when = new Date().toLocaleString();
        if (r.nil) {
          if (!ecTarget) setLoanTile("good", "No loans");
          setTimeout(finishForReport, 1500);
          ok(`EC searched on tnreginet.gov.in · ${when}`);
          $("eResult").innerHTML =
            `<div class="ecnil"><b>Nil EC</b> · TNREGINET: “${esc(r.message)}”</div>
            <div class="dhint">No registered documents (sale, mortgage, lease…) were found for survey
            <b>${esc($("eSv").value)}</b> in <b>${esc($("eV").selectedOptions[0]?.text || "")}</b>
            between <b>${esc($("eF").value)}</b> and <b>${esc($("eT").value)}</b>, so no loans appear in this period.
            Check that the SRO and village are right before relying on it. A nil result can also mean the land is
            registered under a different village or SRO name.</div><div class="ecbtns">${reportBtn()}</div>`;
        } else if (r.pdf && r.download_url) {
          ok(`EC from tnreginet.gov.in · ${when}`);
          const fname = `EC_${($("eV").selectedOptions[0]?.text || "village").replace(/\W+/g, "_")}_S${$("eSv").value.replace(/\W+/g, "-")}.pdf`;
          $("eResult").innerHTML = `<div class="ecbtns">
              <a class="dbtn" href="${esc(r.download_url)}" download="${esc(fname)}">Download EC PDF</a>
              <a class="dbtn link" href="${esc(r.download_url)}" target="_blank">Open in new tab</a></div>
            <div id="eLoans"><div class="dstatus"><span class="spin"></span>Checking this EC for loans…</div></div>
            <iframe class="ecview" src="${esc(r.download_url)}" title="EC"></iframe>`;
          checkLoans(r.download_url.replace("/download/", "/loans/"));
        } else {
          setTimeout(finishForReport, 2500);
          ok(`EC search done on tnreginet.gov.in · ${when}`);
          $("eResult").innerHTML =
            `<div class="dhint">${esc(r.message || "")}</div>` +
            (r.result_image_base64
              ? `<img class="ecshot" src="data:image/png;base64,${r.result_image_base64}" alt="TNREGINET result page">`
              : `<pre class="ectext">${esc(r.result_text || "No result text")}</pre>`);
        }
      } catch (e) {
        busy(false);
        err(e.message);
      }
    };
    $("eCapTxt").onkeydown = (e) => {
      if (e.key === "Enter") $("eCapGo").click();
    };
    if (autoStart) $("eGo").click();
  }

  // =================== Upload an EC or Patta file ===================
  const UP_ICON =
    '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M6 9l6-6 6 6M5 20h14"/></svg>';
  const readB64 = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(new Error("Could not read the file."));
      r.readAsDataURL(file);
    });
  const sameSurvey = (list, s) =>
    !list ||
    !list.length ||
    list.some(
      (x) =>
        String(x).split("/")[0].trim().toUpperCase() ===
        String(s).trim().toUpperCase(),
    );

  // Works from the plot panel (plot already chosen) and from the top-bar Upload button
  // (no plot yet: we read the village + survey from the document and find the plot on the map).
  function openUpload(opts = {}) {
    let p = opts.fromHeader ? null : getParcel();
    open(
      "Upload an EC or Patta",
      `${p ? parcelLine(p) : `<div class="dparcel">No plot selected. PlotChoice will read the village and survey number from the document and find the plot on the map.</div>`}
      <p class="dhint">Upload the EC PDF (from tnreginet.gov.in) or the Patta (from eservices.tn.gov.in).
        PlotChoice reads it, finds loans in an EC, checks the survey number, and prepares the land report with an AI summary.</p>
      <div class="drow"><b>Document</b>
        <label class="inl"><input type="radio" name="uKind" value="auto" checked> Detect automatically</label>
        <label class="inl"><input type="radio" name="uKind" value="ec"> EC</label>
        <label class="inl"><input type="radio" name="uKind" value="patta"> Patta / Chitta</label></div>
      <label class="udrop" id="uDrop">${UP_ICON}<span><b>Choose a file</b> or drop it here</span>
        <small>PDF, or a photo (JPG/PNG) of a Patta · up to 15 MB</small>
        <input type="file" id="uFile" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"></label>
      <div class="dhint" id="uName"></div>
      <button class="dbtn" id="uGo" disabled>Upload and read</button>
      <div id="docStatus" class="dstatus"></div><div id="uFind"></div><div id="uResult"></div>`,
    );
    let file = null;
    const pick = (f) => {
      file = f || null;
      $("uName").textContent = file
        ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB`
        : "";
      $("uGo").disabled = !file;
    };
    $("uFile").onchange = (e) => pick(e.target.files[0]);
    const drop = $("uDrop");
    ["dragenter", "dragover"].forEach((ev) =>
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.add("over");
      }),
    );
    ["dragleave", "drop"].forEach((ev) =>
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.remove("over");
      }),
    );
    drop.addEventListener("drop", (e) => pick(e.dataTransfer.files[0]));

    $("uGo").onclick = async () => {
      if (!file) return;
      if (file.size > 15 * 1024 * 1024)
        return err("The file is larger than 15 MB.");
      const kind = document.querySelector("input[name=uKind]:checked").value;
      $("uGo").disabled = true;
      $("uResult").innerHTML = "";
      $("uFind").innerHTML = "";
      busy(true, "Reading the document…");
      try {
        const r = await api("/api/docs/upload/file", {
          kind,
          filename: file.name,
          data_base64: await readB64(file),
        });
        busy(false);
        $("uGo").disabled = false;
        if (p) return applyUpload(p, r);
        // no plot yet -> find it from what the document says
        const doc = docPlace(r);
        busy(
          true,
          `Finding ${doc.village || "the village"} · survey ${doc.survey || "?"} on the map…`,
        );
        const found = await locatePlot(doc);
        busy(false);
        if (found.parcel) {
          p = found.parcel;
          return applyUpload(
            p,
            r,
            `Found on the map: survey ${p.survey_no}, ${p.village} (${p.taluk}, ${p.district}).`,
          );
        }
        chooseVillage(doc, found.candidates, r);
      } catch (e) {
        busy(false);
        $("uGo").disabled = false;
        err(e.message);
      }
    };
  }

  // village / survey written in the uploaded document
  function docPlace(r) {
    if (r.kind === "ec") {
      const e = r.ec || {};
      return {
        village: e.reg_village || "",
        village_en: e.reg_village_en || "",
        district: "",
        survey: String(e.survey || "").split(/[ ,]+/)[0] || "",
        all_surveys: e.survey || "",
      };
    }
    const f = r.patta?.fields || {};
    return {
      village: f.Village || "",
      district: f.District || "",
      taluk: f.Taluk || "",
      survey: (r.patta?.surveys || [])[0] || "",
    };
  }

  // search the map's village list (spellings differ: Vilathuppatty / Vilathuppatti), then the survey
  async function locatePlot(doc) {
    if (!doc.village) return { parcel: null, candidates: [] };
    const q = key(doc.village).slice(0, 5) || doc.village.slice(0, 4);
    let list = [];
    for (const term of [
      doc.village,
      doc.village.slice(0, 6),
      doc.village.slice(0, 4),
    ]) {
      try {
        list = await DS.searchVillages(term);
      } catch (e) {
        list = [];
      }
      if (list.length) break;
    }
    const scored = list
      .map((v) => ({
        ...v,
        score:
          sim(v.name, doc.village) +
          (doc.district && sim(v.district || "", doc.district) > 0.8
            ? 0.15
            : 0) +
          (doc.taluk && sim(v.taluk || "", doc.taluk) > 0.8 ? 0.1 : 0),
      }))
      .filter((v) => v.score > 0.55 || key(v.name).startsWith(q))
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (
      best &&
      best.score >= 0.9 &&
      doc.survey &&
      (scored.length === 1 || best.score - scored[1].score > 0.05)
    ) {
      const parcel = await findAndShow(best.code, doc.survey);
      if (parcel) return { parcel, candidates: scored };
    }
    return { parcel: null, candidates: scored.slice(0, 6) };
  }

  async function findAndShow(villageCode, survey) {
    const base = String(survey).split("/")[0].trim();
    let parcel = null;
    try {
      parcel =
        (await DS.findParcel(villageCode, survey)) ||
        (base !== survey ? await DS.findParcel(villageCode, base) : null);
    } catch (e) {
      parcel = null;
    }
    if (!parcel) return null;
    const [lat, lng] = parcel.centroid;
    if (typeof map !== "undefined")
      map.flyTo({ center: [lng, lat], zoom: 17.5 });
    if (typeof show === "function") show(parcel, lng, lat);
    return parcel;
  }

  // could not decide by itself: let the person pick the village (and fix the survey)
  function chooseVillage(doc, candidates, r) {
    const vOpts = (list) =>
      list
        .map(
          (v) =>
            `<option value="${esc(v.code)}">${esc(v.name)} · ${esc(v.taluk || "")}${v.district ? ", " + esc(v.district) : ""}</option>`,
        )
        .join("");
    $("uFind").innerHTML = `<div class="rprun"><b>Which plot is this?</b>
        The document says village “${esc(doc.village || "not found")}”, survey “${esc(doc.survey || "not found")}”.
        ${
          candidates.length
            ? "Check the village and survey number below."
            : `No village called “${esc(doc.village || "?")}” was found on the map. The village in an EC is the <i>registration</i> village, which can differ from the map's revenue village,
             and Chennai city villages are listed by taluk and number (for example “Velachery · village 089”). Search for the village or taluk below, or make the report from the document only.`
        }</div>
      <div class="drow">
        <label style="flex:2">Search village or taluk<input id="uQ" placeholder="e.g. Velachery, Mylapore, Alandur" value="${esc(candidates.length ? "" : "")}"></label></div>
      <div class="drow">
        <label style="flex:2">Village<select id="uVil">${candidates.length ? vOpts(candidates) : `<option value="">Type above to search…</option>`}</select></label>
        <label style="flex:1">Survey no<input id="uSv" value="${esc(doc.survey)}"></label>
        <button class="dbtn" id="uLoc">Find plot</button></div>
      <div class="ecbtns"><button class="dbtn link" id="uDocOnly">${r.kind === "patta" ? "Fetch the EC and make the report (without the map)" : "Make the report from the document only"}</button></div>`;
    $("uDocOnly").onclick = () => docOnlyReport(doc, r);
    let qt = null;
    $("uQ").oninput = () => {
      clearTimeout(qt);
      qt = setTimeout(async () => {
        const q = $("uQ").value.trim();
        if (q.length < 2) return;
        let list = [];
        try {
          list = await DS.searchVillages(q);
        } catch (e) {
          list = [];
        }
        $("uVil").innerHTML = list.length
          ? vOpts(list)
          : `<option value="">No village matches “${esc(q)}”</option>`;
      }, 250);
    };
    $("uLoc").onclick = async () => {
      const code = $("uVil").value,
        sv = $("uSv").value.trim();
      if (!code) return err("Search and pick a village first.");
      if (!sv) return err("Enter the survey number.");
      busy(true, "Finding the plot…");
      const parcel = await findAndShow(code, sv);
      busy(false);
      if (!parcel)
        return err(
          `Survey ${sv} was not found in that village. In Chennai city the map's survey number is the block number.`,
        );
      $("uFind").innerHTML = "";
      applyUpload(
        parcel,
        r,
        `Plot: survey ${parcel.survey_no}, ${parcel.village} (${parcel.taluk}, ${parcel.district}).`,
      );
    };
  }

  // report without a map plot: everything comes from the document
  function docOnlyReport(doc, r) {
    const sv = String(doc.survey || "").trim();
    const parcel = {
      id: null,
      geometry: null,
      road_widening: null,
      neighbours: [],
      rev_codes: {},
      survey_no: sv.split("/")[0] || "–",
      subdiv: sv.includes("/") ? sv.split("/").slice(1).join("/") : "",
      village: doc.village || "–",
      taluk: doc.taluk || "",
      district: doc.district || "",
      sro: r.ec?.sro || "",
      village_en: doc.village_en || "",
      all_surveys: doc.all_surveys || "",
    };
    closeByUser();
    if (r.kind === "patta") {
      // the Patta names the revenue village + district: find its SRO and fetch the EC, then the report opens
      openEC({ forReport: true, parcel, facts: factsFromUpload(r, parcel) });
      return;
    }
    LandReport.open({ force: true, parcel, facts: factsFromUpload(r, parcel) });
  }

  // what an uploaded document adds to the report
  function factsFromUpload(r, p) {
    const when = new Date().toISOString();
    if (r.kind === "ec") {
      const e = r.ec || {};
      return {
        ec: {
          source: "upload",
          filename: r.filename,
          when,
          nil: !!e.nil,
          pdf: true,
          download_url: r.download_url,
          message: e.nil
            ? "No Documents registered during the Search Period."
            : "",
          zone: "",
          reg_district: "",
          sro: e.sro || "",
          reg_village: e.reg_village || "",
          from: e.from || "",
          to: e.to || "",
          survey: e.survey || p.survey_no,
          subdiv: "",
        },
        loans: r.loans,
      };
    }
    const P = r.patta || {};
    return {
      patta: {
        source: "upload",
        filename: r.filename,
        when,
        fields: P.fields || {},
        rows: P.rows || [],
        surveys: P.surveys || [],
        method: r.method,
      },
    };
  }

  // store what the document says for this plot and show it
  function applyUpload(p, r, foundMsg = "") {
    const F = factsFor(p);
    Object.assign(F, factsFromUpload(r, p));
    if (r.kind === "ec") {
      const e = r.ec || {};
      const L = r.loans || {},
        open = L.open_loans || 0;
      setLoanTile(
        open ? "bad" : "good",
        open ? `${open} open loan${open > 1 ? "s" : ""}` : "No open loans",
      );
      ok(foundMsg || `EC read from ${r.filename}`);
      const surveys = String(e.survey || "")
        .split(/[ ,]+/)
        .filter(Boolean);
      $("uResult").innerHTML =
        (sameSurvey(surveys, p.survey_no)
          ? ""
          : `<div class="loanbox bad"><b>This EC is for survey ${esc(e.survey)}, but the plot is survey ${esc(p.survey_no)}.</b>
          <div class="m">Check you uploaded the right EC. The report will show this warning.</div></div>`) +
        `<table class="dtab"><tr><th>SRO</th><td>${esc(e.sro || "–")}</td></tr><tr><th>Village</th><td>${esc(e.reg_village || "–")}</td></tr>
          <tr><th>Survey</th><td>${esc(e.survey || "–")}</td></tr><tr><th>Period</th><td>${esc(e.from || "?")} to ${esc(e.to || "?")}</td></tr></table>
        <div class="loanbox ${open ? "bad" : ""}"><b>${esc(L.verdict || "")}</b>
          <div class="m">${(L.entries || []).length} document(s) read · ${(L.loans || []).length} loan(s) found · read by ${esc(aiLabel(L.method))}</div></div>
        <div class="ecbtns">${reportBtn()}<a class="dbtn link" href="${esc(r.download_url)}" target="_blank">Open the EC</a></div>`;
    } else {
      const P = r.patta || {};
      ok(foundMsg || `Patta read from ${r.filename}`);
      const fl = Object.entries(P.fields || {});
      $("uResult").innerHTML =
        (sameSurvey(P.surveys, p.survey_no)
          ? ""
          : `<div class="loanbox bad"><b>This Patta lists survey ${esc((P.surveys || []).join(", "))}, not survey ${esc(p.survey_no)}.</b>
          <div class="m">Check you uploaded the right Patta. The report will show this warning.</div></div>`) +
        (fl.length
          ? `<table class="dtab">${fl.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>`
          : "") +
        ((P.rows || []).length > 1
          ? `<table class="dtab"><tr>${P.rows[0].map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${P.rows
              .slice(1)
              .map(
                (rw) =>
                  `<tr>${rw.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`,
              )
              .join("")}</table>`
          : "") +
        `<div class="dhint">Read by ${esc(aiLabel(r.method))}. Owner details are shown for this request only.</div>
         ${
           F.ec && F.loans
             ? ""
             : `<div class="rprun"><b>Next: loans and owner history from the EC</b>
           The Patta gives the current owner. The EC shows every sale and loan on survey ${esc(p.survey_no)}. Fetch it from tnreginet.gov.in (one captcha) and the report opens by itself.</div>`
         }
         <div class="ecbtns">${F.ec && F.loans ? "" : `<button class="dbtn" id="uFetchEC">Fetch EC and loans for this survey</button>`}${reportBtn()}</div>`;
      const goEC = () => {
        closeByUser();
        openEC({ forReport: true });
      };
      if ($("uFetchEC")) {
        $("uFetchEC").onclick = goEC;
        // run fully: the Patta has the village and survey, so go straight on to the EC (only the captcha is manual)
        $("docStatus").innerHTML =
          `<span class="dok">Patta read. Opening the EC search for survey ${esc(p.survey_no)}…</span>`;
        setTimeout(() => {
          if ($("uFetchEC")) goEC();
        }, 1800);
      }
    }
  }

  function init(parcelGetter) {
    getParcel = parcelGetter;
    $("docClose").onclick = closeByUser;
    $("docModal").onclick = (e) => {
      if (e.target.id === "docModal") closeByUser();
    };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    $("actPatta").onclick = () => openEservices("patta");
    $("actFMB").onclick = () => openEservices("fmb");
    if ($("actAReg")) $("actAReg").onclick = () => openEservices("areg");
    if ($("actTslr")) $("actTslr").onclick = openTslr;
    if ($("actWaqf")) $("actWaqf").onclick = () => openWaqf();
    if ($("actTngis")) $("actTngis").onclick = () => openTngis();
    if ($("actGV")) $("actGV").onclick = () => openGuideline();
    setTimeout(tngisOnLoad, 800); // ask once per browser session to log in to TNGIS
    $("actEC").onclick = openEC;
    if ($("actUpload")) $("actUpload").onclick = openUpload;
    if ($("hdUpload"))
      $("hdUpload").onclick = () => openUpload({ fromHeader: true });
    if ($("actLoan")) $("actLoan").onclick = openEC;
  }
  // When a plot is clicked, show what is already saved for it on the tiles
  function refreshTiles() {
    const p = getParcel();
    if (!p) return;
    const F = factsFor(p);
    if (F.loans) {
      const n = F.loans.open_loans || 0;
      setLoanTile(
        n ? "bad" : "good",
        n ? `${n} open loan${n > 1 ? "s" : ""}` : "No open loans",
      );
    }
    if (F.areg?.land) setAregTile(F.areg.land);
    else {
      const t = $("actAReg");
      if (t) t.className = "act ready";
      if ($("actARegTxt")) $("actARegTxt").textContent = "Land type";
    }
    if (F.waqf) setWaqfTile(F.waqf);
    else {
      const t = $("actWaqf");
      if (t) t.className = "act ready";
      if ($("actWaqfTxt")) $("actWaqfTxt").textContent = "Waqf land";
    }
  }
  return {
    init,
    openEC,
    openUpload,
    openReport,
    runReport,
    refreshTiles,
    openGuideline,
    persist: () => persist(getParcel()),
    facts: () => factsFor(getParcel()),
    _sim: sim,
    _toList: toList,
    _pick: pick,
  };
})();
