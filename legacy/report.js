/* PlotChoice land report – a summary of everything we know about one plot.
 *
 * Built from: the plot (TNGIS boundary), road-widening check, EC + loans (if fetched),
 * Patta / FMB (if fetched). Anything not fetched is shown as "Not checked", never as clean.
 * The summary paragraph, "to confirm" items and next steps are written by AI
 * (/api/docs/report/summary) from facts only – no owner names are sent. Without an AI key the
 * report uses its own wording.
 *
 * LandReport.open() – opens the report for the current plot. "Download PDF" uses the browser's
 * print dialog (Save as PDF).
 */
const LandReport = (() => {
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
  const fmt = (n) => Math.round(n).toLocaleString("en-IN");
  const kmText = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2)} km`);
  let getParcel = () => null,
    getFacts = () => ({});

  // ---------------- scoring (higher = more risk, like LandLens) ----------------
  function score(p, f) {
    const cats = [];
    const ec = f.ec,
      L = f.loans,
      rw = p.road_widening;

    let enc = 15,
      encNote = "EC not fetched";
    if (ec && L) {
      const open = L.open_loans || 0;
      enc = open
        ? Math.min(30, 20 + 5 * (open - 1))
        : L.unmatched_closers?.length
          ? 3
          : ec.nil
            ? 3
            : 0;
      encNote = open
        ? `${open} open loan${open > 1 ? "s" : ""}`
        : ec.nil
          ? "nil EC"
          : "no open loan";
    } else if (ec) {
      enc = 10;
      encNote = "loan check not done";
    }
    cats.push({ name: "Encumbrance", pts: enc, max: 30, note: encNote });

    let r = 10,
      rNote = "not checked";
    if (rw) {
      if (rw.status === "notified") {
        r = 30;
        rNote = "notified for acquisition";
      } else if (rw.status === "corridor") {
        const pct = Math.max(...rw.corridor.map((h) => h.pct_60 || 0), 0);
        r = Math.min(28, 12 + Math.round(pct * 0.16));
        rNote = `${pct}% inside NH corridor`;
      } else {
        r = 0;
        rNote = "clear";
      }
    }
    const P = p.power;
    if (P?.status === "crosses" && r < 25) {
      r = 25;
      rNote =
        (rNote === "clear" ? "" : rNote + "; ") + "HT power line over the plot";
    } else if (P?.status === "corridor" && r < 18) {
      r = 18;
      rNote =
        (rNote === "clear" ? "" : rNote + "; ") + "inside HT line corridor";
    }
    cats.push({
      name: "Road widening / HT line",
      pts: r,
      max: 30,
      note: rNote,
    });

    {
      const o = ownership(f),
        A = f.areg?.land;
      let pts = o.match === false ? 15 : f.patta ? 0 : 10;
      let note =
        o.match === false
          ? "owner differs from EC"
          : o.match
            ? "owner matches EC"
            : f.patta
              ? "patta read"
              : "patta not fetched";
      if (A?.verdict === "restricted") {
        pts = 20;
        note = "A-Register: " + restrictedLabels(A).join(", ").toLowerCase();
      } // temple / water body / poramboke
      const W = p.water;
      // The map is a warning; the A-Register / TSLR is the government record and wins.
      const big = W?.status === "inside" && W.inside.some((x) => x.pct >= 10);
      if (big && A?.verdict !== "private" && pts < 20) {
        pts = 20;
        note = "plot overlaps a water body on the map";
      } else if (W?.status === "inside" && pts < 8) {
        pts = 8;
        note +=
          A?.verdict === "private"
            ? "; map shows a water body overlap but the A-Register says private – check"
            : "; small water body overlap on the map – check";
      } else if (W?.status === "near" && pts < 8) {
        pts = 8;
        note += `; within ${W.near_m} m of a water body`;
      }
      const Q = f.waqf;
      if (Q?.status === "waqf" && pts < 20) {
        pts = 20;
        note = "listed in the Waqf Board lands list";
      } else if (Q?.status === "check" && pts < 8) {
        pts = 8;
        note += "; possible Waqf land entry – check";
      }
      const B = p.burial;
      if (
        B?.status === "inside" &&
        B.inside.some((x) => x.pct >= 10) &&
        A?.verdict !== "private" &&
        pts < 20
      ) {
        pts = 20;
        note = "plot overlaps a burial ground on the map";
      } else if (B?.status === "inside" && pts < 8) {
        pts = 8;
        note += "; burial ground overlap on the map – check";
      }
      cats.push({ name: "Title / Patta", pts, max: 20, note });
    }
    cats.push({
      name: "Boundary / FMB",
      pts: f.fmb ? 0 : 5,
      max: 10,
      note: f.fmb ? "FMB fetched" : "FMB not fetched",
    });

    let cov = 10,
      covNote = "no EC";
    if (ec) {
      const yrs = years(ec.from, ec.to);
      cov = yrs >= 30 ? 0 : yrs >= 13 ? 3 : 6;
      covNote = `${yrs} years searched`;
    }
    cats.push({ name: "EC coverage", pts: cov, max: 10, note: covNote });

    const total = cats.reduce((a, c) => a + c.pts, 0);
    const level = total >= 50 ? "HIGH" : total >= 25 ? "MEDIUM" : "LOW";
    return { cats, total, level };
  }
  const RESTRICTED = [
    "temple",
    "water_body",
    "poramboke",
    "government",
    "burial",
    "road",
  ];
  const restrictedLabels = (A) =>
    (A?.flags || [])
      .map((fl, i) => (RESTRICTED.includes(fl) ? A.labels[i] : null))
      .filter(Boolean);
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
  const years = (a, b) =>
    a && b
      ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 3.15576e10))
      : 0;
  const dmy = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return isNaN(d)
      ? iso
      : d.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  };

  // ---------------- facts (what is sent to the AI – no names) ----------------
  function factsForAI(p, f, sc) {
    const L = f.loans,
      ec = f.ec,
      rw = p.road_widening || {};
    const count = {};
    (L?.entries || []).forEach(
      (e) => (count[e.kind || "other"] = (count[e.kind || "other"] || 0) + 1),
    );
    return {
      plot: {
        district: p.district,
        taluk: p.taluk,
        village: p.village,
        survey_no: p.survey_no,
        sub_division: p.subdiv || "",
        ...(p.geometry
          ? {
              area_sq_m: Math.round(p.area_sqm),
              area_sq_ft: Math.round(p.area_sqm * 10.7639),
              area_acres: +(p.area_sqm / 4046.86).toFixed(2),
              neighbouring_surveys: p.neighbours,
              boundary_source: "TNGIS digital cadastral map",
            }
          : {
              on_map: false,
              note: "plot not on the map (district not loaded): area, boundary and road widening not checked",
            }),
      },
      encumbrance_certificate: ec
        ? {
            fetched: true,
            source:
              ec.source === "upload" ? "uploaded by user" : "tnreginet.gov.in",
            registration_office: `${ec.sro} SRO, ${ec.reg_district}`,
            registration_village: ec.reg_village,
            period: `${dmy(ec.from)} to ${dmy(ec.to)}`,
            years: years(ec.from, ec.to),
            nil_ec: ec.nil,
            documents_found: L?.entries?.length ?? null,
            documents_by_type: count,
            loans: (L?.loans || []).map((l) => ({
              doc_no: l.doc_no,
              date: l.date,
              type: l.nature,
              amount: l.amount,
              status: l.status,
              closed_by: l.closed_by,
            })),
            receipts_without_matching_loan: L?.unmatched_closers || [],
            read_by: L?.method || "",
          }
        : { fetched: false },
      road_widening: {
        status: rw.status || "not checked",
        corridors: (rw.corridor || []).map((h) => ({
          road: h.road,
          distance_m: h.distance_m,
          pct_in_60m_row: h.pct_60,
          area_in_60m_row_sq_m: h.area_60_m2,
        })),
        notices: (rw.notices || []).map((n) => ({
          project: n.project,
          act: n.act_section,
          notification: n.notification_no,
          date: n.date,
        })),
        nearest_nh: rw.nearest_nh || null,
        method: rw.method || "",
        sources: rw.sources_checked || [],
      },
      patta: f.patta
        ? {
            read: true,
            source:
              f.patta.source === "upload"
                ? "uploaded by user"
                : "eservices.tn.gov.in",
            land_type: f.patta.fields?.["Land type"] || "",
            survey_rows: (f.patta.rows || []).length
              ? Math.max(
                  0,
                  f.patta.rows.length - (f.patta.source === "upload" ? 1 : 0),
                )
              : 0,
          }
        : { read: false },
      fmb_sketch: { fetched: !!f.fmb },
      water_bodies: p.water
        ? {
            status: p.water.status,
            overlaps: (p.water.inside || []).map((x) => ({
              kind: x.kind,
              pct_of_plot: x.pct,
            })),
            near: (p.water.near || []).map((x) => ({
              kind: x.kind,
              distance_m: x.distance_m,
            })),
            source: p.water.source || "",
          }
        : { status: "not checked" },
      ht_power_line: p.power
        ? {
            status: p.power.status,
            crossing_kv: (p.power.crosses || []).map((x) => x.kv),
            corridor_kv: (p.power.corridor || []).map((x) => x.kv),
            towers_on_plot: p.power.towers_on_plot || 0,
          }
        : { status: "not checked" },
      government_facilities_km: f.tngis?.facilities
        ? Object.fromEntries(
            Object.entries(f.tngis.facilities)
              .filter(([, v]) => v.length)
              .map(([k, v]) => [k, v[0].km]),
          )
        : { status: "not checked" },
      nearby_km:
        p.nearby?.status === "ok"
          ? Object.fromEntries(
              Object.entries(p.nearby.places).map(([k, v]) => [
                k,
                v.items[0]?.km,
              ]),
            )
          : { status: "not checked" },
      nuisance:
        p.nearby?.status === "ok"
          ? (p.nearby.warnings || []).map((w) => ({
              what: w.cat,
              distance_m: w.m,
            }))
          : [],
      burial_ground: p.burial
        ? {
            status: p.burial.status,
            near_m: (p.burial.near || []).map((x) => x.distance_m),
          }
        : { status: "not checked" },
      tasmac_shops:
        p.tasmac && p.tasmac.status !== "not_loaded"
          ? {
              status: p.tasmac.status,
              nearest_operating_shop_m: p.tasmac.nearest
                ? p.tasmac.nearest.distance_m
                : null,
              nearest_direction: p.tasmac.nearest
                ? p.tasmac.nearest.direction
                : "",
              nearest_position_in_doubt: p.tasmac.nearest
                ? p.tasmac.nearest.conf !== "ok"
                : false,
              operating_shops_within_m: p.tasmac.within,
              straight_line_from_plot_boundary: true,
            }
          : { status: "not checked" },
      groundwater:
        p.groundwater?.status === "ok"
          ? {
              avg_depth_m: p.groundwater.avg_depth_m,
              band: p.groundwater.band,
              wells: p.groundwater.wells.map((w) => ({
                distance_km: w.distance_km,
                depth_m: w.depth_m,
                date: w.date,
                change_m: w.change_m,
              })),
            }
          : { status: p.groundwater?.status || "not checked" },
      guideline_value: gvFacts(f)
        ? {
            text: gvFacts(f).text,
            classification: gvFacts(f).cls || "",
            from: gvFacts(f).from,
          }
        : { checked: false },
      waqf: f.waqf
        ? {
            status: f.waqf.status,
            matches: (f.waqf.matches || []).length,
            possible: (f.waqf.check || []).length,
            institutions_checked: f.waqf.institutions_checked,
            institutions_found: f.waqf.institutions_found,
          }
        : { checked: false },
      a_register: f.areg
        ? {
            read: true,
            verdict: f.areg.land?.verdict || "unknown",
            land_types: f.areg.land?.labels || [],
          }
        : { read: false },
      ownership: (() => {
        const o = ownership(f);
        return {
          patta_owner_known: !!o.pattaOwner,
          ec_transfers: o.transfers.length,
          ec_names_read: o.ecNames,
          patta_matches_latest_ec_buyer: o.match,
        };
      })(),
      not_checked_by_this_tool: [
        "court cases",
        "land use / zoning approvals",
        ...(f.areg
          ? ["waqf land register"]
          : ["government / temple / waqf land registers"]),
        "guideline value",
      ],
      risk_score: {
        total: sc.total,
        level: sc.level,
        parts: sc.cats.map((c) => `${c.name} ${c.pts}/${c.max} (${c.note})`),
      },
    };
  }

  // ---------------- wording when no AI is available ----------------
  function ruleText(p, f, sc) {
    const ec = f.ec,
      L = f.loans,
      rw = p.road_widening;
    const acres = (p.area_sqm / 4046.86).toFixed(2);
    const s = [
      p.geometry
        ? `Survey ${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""} in ${p.village} village, ${p.taluk} taluk, ${p.district} district, covers about ${fmt(p.area_sqm * 10.7639)} sq ft (${acres} acre) as drawn on the TNGIS map.`
        : `Survey ${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""} in ${p.village} village${p.district ? ", " + p.district + " district" : ""}, as stated in the uploaded document. The plot is not on the PlotChoice map, so its boundary, area and road widening were not checked.`,
    ];
    const toc = [],
      steps = [];
    if (ec) {
      const yrs = years(ec.from, ec.to);
      if (ec.nil)
        s.push(
          `The encumbrance certificate from ${ec.sro} SRO for ${dmy(ec.from)} to ${dmy(ec.to)} (${yrs} years) shows no registered documents.`,
        );
      else
        s.push(
          `The encumbrance certificate from ${ec.sro} SRO for ${dmy(ec.from)} to ${dmy(ec.to)} (${yrs} years) lists ${L?.entries?.length ?? "several"} document(s).`,
        );
      if (L?.open_loans) {
        s.push(
          `${L.open_loans} loan document(s) have no matching receipt or release in the EC, so they may still be open.`,
        );
        (L.loans || [])
          .filter((l) => l.status === "open")
          .forEach((l) =>
            toc.push({
              title: `Loan ${l.doc_no} has no release`,
              detail: `${l.nature}${l.amount ? " for ₹" + l.amount : ""} registered ${l.date || ""}. No receipt or release naming it was found in this EC.`,
              source: "Encumbrance certificate",
            }),
          );
        steps.push(
          "Ask the seller for the loan closure letter and the registered receipt/release for each open loan.",
        );
      } else if (L?.loans?.length)
        s.push("Every loan in the EC has a matching receipt or release.");
      else if (!ec.nil)
        s.push("No loan (mortgage) documents were found in it.");
      if (ec.nil)
        toc.push({
          title: "Nil EC – confirm the village and SRO",
          detail: `A nil EC can also mean the land is registered under another village or SRO name than “${ec.reg_village}” at ${ec.sro}.`,
          source: "Encumbrance certificate",
        });
    } else {
      s.push(
        "The encumbrance certificate has not been fetched yet, so loans and past sales are not checked.",
      );
      steps.push("Fetch the EC for at least 30 years and check it for loans.");
    }
    if (rw?.status === "notified") {
      s.push("This survey is named in a road acquisition notice.");
      toc.push({
        title: "Road acquisition notice",
        detail:
          "The survey number appears in a gazette notice for road widening. Part or all of the land may be acquired.",
        source: "Gazette notices",
      });
    } else if (rw?.status === "corridor") {
      const h = rw.corridor[0];
      s.push(
        `Part of the plot lies inside the modelled widening corridor of ${h.road} (${h.pct_60}% within a 60 m right of way).`,
      );
      toc.push({
        title: `${h.road} widening corridor`,
        detail: `${fmt(h.area_60_m2)} m² of the plot is within 30 m of the highway centre line. This is a model, not a notice.`,
        source: "NH centre lines (modelled corridor)",
      });
      steps.push(
        "Check NHAI / Highways Department 3A, 3D or Section 15 notices for this village.",
      );
    } else if (rw)
      s.push("No national-highway widening corridor touches this survey.");
    if (!p.geometry)
      steps.push(
        "Check road widening and the boundary on the TNGIS GI Viewer, or add this district to PlotChoice.",
      );
    if (!f.patta) {
      s.push("Patta (owner and land type) has not been read yet.");
      steps.push(
        "Read the patta and confirm the seller is the patta holder for this survey.",
      );
    }
    {
      const o = ownership(f);
      if (o.match === false) {
        s.push(
          "The Patta owner is not the buyer in the latest transfer shown in the EC.",
        );
        toc.push({
          title: "Patta and EC owners differ",
          detail:
            "The Patta is in a different name from the latest buyer in the EC. The Patta transfer (mutation) may be pending, or a sale may be unregistered.",
          source: "Patta + Encumbrance certificate",
        });
        steps.push(
          "Ask the seller for the patta transfer order, or apply for mutation before registration.",
        );
      } else if (o.match === true)
        s.push("The Patta owner matches the latest buyer in the EC.");
    }
    {
      const A = f.areg?.land;
      if (A?.verdict === "restricted") {
        const l = restrictedLabels(A).join(", ");
        s.push(`The A-Register classifies this survey as ${l.toLowerCase()}.`);
        toc.push({
          title: `A-Register: ${l}`,
          detail:
            "Temple, water-body and poramboke land usually cannot be sold privately. Confirm on the A-Register extract and with the Tahsildar before paying anything.",
          source: "A-Register (eservices.tn.gov.in)",
        });
        steps.push(
          "Get the A-Register extract certified by the Village Administrative Officer / Tahsildar.",
        );
      } else if (A?.verdict === "private")
        s.push("The A-Register shows this survey as private (ryotwari) land.");
      else if (!f.areg)
        steps.push(
          "Check the A-Register to confirm the land is not temple, water-body or poramboke land.",
        );
    }
    {
      const W = p.water;
      if (W?.status === "inside") {
        const x = W.inside[0];
        s.push(
          `On the map the plot overlaps ${x.name ? x.name + " (" + x.kind + ")" : "a " + x.kind} by about ${fmt(x.overlap_m2)} m² (${x.pct}%).`,
        );
        toc.push({
          title: "Plot overlaps a water body",
          detail: `${x.pct}% of the plot lies inside a mapped ${x.kind}. Water bodies cannot be bought or built on; boundaries on the map can be off by a few metres, so confirm with the FMB and A-Register.`,
          source: W.source,
        });
        steps.push(
          "Compare the FMB sketch with the water body edge on the ground, and check the A-Register classification.",
        );
      } else if (W?.status === "near")
        s.push(
          `A ${W.near[0].kind} is ${W.near[0].distance_m} m from the plot; buffer rules around tanks and channels can limit building.`,
        );
      else if (W?.status === "clear")
        s.push("No mapped water body is on or next to the plot.");
      const P = p.power,
        B = p.burial;
      if (P?.status === "crosses") {
        const x = P.crosses[0];
        s.push(
          `An HT power line${x.kv ? " (" + x.kv + " kV)" : ""} passes over the plot.`,
        );
        toc.push({
          title: "HT power line over the plot",
          detail: `About ${x.length_m} m of ${x.kv ? x.kv + " kV " : ""}line crosses the plot${P.towers_on_plot ? " and a tower stands on it" : ""}. No construction is allowed under the line or inside its safety corridor.`,
          source: P.source,
        });
        steps.push(
          "Ask TANGEDCO / TANTRANSCO for the line's voltage and safety corridor before planning any building.",
        );
      } else if (P?.status === "corridor") {
        const x = P.corridor[0];
        s.push(
          `The plot is ${x.distance_m} m from an HT power line, inside its usual safety corridor.`,
        );
        toc.push({
          title: "Inside an HT line safety corridor",
          detail: `${x.kv ? x.kv + " kV " : ""}line ${x.distance_m} m away; its usual corridor is about ${x.corridor_m} m each side. Building near it is restricted.`,
          source: P.source,
        });
      }
      if (B?.status === "inside") {
        s.push("On the map the plot overlaps a burial ground.");
        toc.push({
          title: "Plot overlaps a burial ground",
          detail:
            "A mapped burial ground or crematorium overlaps the plot. Confirm with the A-Register classification and on site.",
          source: B.source,
        });
      } else if (B?.status === "near")
        s.push(`A burial ground is within ${B.near_m} m of the plot.`);
      for (const w of p.nearby?.warnings || []) {
        s.push(
          `${w.label} ${w.inside ? "touches the plot" : "about " + kmTxt(w.m / 1000) + " away"}.`,
        );
        if (w.cat === "landfill")
          toc.push({
            title: `Landfill / dump yard ${w.inside ? "next to the plot" : kmTxt(w.m / 1000) + " away"}`,
            detail:
              "Landfills bring smell, flies, groundwater risk and lower resale value. Visit at different times of day.",
            source: p.nearby.source,
          });
      }
      const G = p.groundwater;
      if (G?.status === "ok")
        s.push(
          `Groundwater at the nearest observation wells is about ${G.avg_depth_m} m below ground (${G.band}).`,
        );
      const T = p.tasmac;
      if (T?.status === "ok") {
        const n = T.nearest;
        s.push(
          n.on_plot
            ? "A TASMAC shop is mapped on the plot."
            : `The nearest operating TASMAC shop is ${kmText(n.distance_m)} ${n.direction} of the plot boundary in a straight line${n.conf !== "ok" ? " (the position of that shop is in doubt)" : ""}.`,
        );
      } else if (T?.status === "none_near")
        s.push(
          `No operating TASMAC shop is mapped within ${T.look_m / 1000} km of the plot.`,
        );
    }
    {
      const Q = f.waqf;
      if (Q?.status === "waqf") {
        s.push(
          "The survey is listed in the Tamil Nadu Waqf Board's lands list.",
        );
        toc.push({
          title: "Listed as Waqf land",
          detail: `${(Q.matches || []).map((m) => (m.waqf_name_en || m.waqf_name) + " (ID " + m.waqf_id + ")").join(", ")} lists survey ${Q.searched?.survey_no} in ${Q.searched?.village}. Waqf property cannot be sold; get a written clearance from the Waqf Board.`,
          source: Q.source,
        });
        steps.push(
          "Write to the Tamil Nadu Waqf Board for a no-objection / clearance on this survey.",
        );
      } else if (Q?.status === "check")
        toc.push({
          title: "Possible Waqf land entry",
          detail:
            "A Waqf institution lists the same survey number here with a different sub-division, or the village could not be compared. Check the entry on tnwb.tn.gov.in.",
          source: Q.source,
        });
      else if (Q?.status === "clear")
        s.push("The survey is not in the Waqf Board's lands list.");
      else if (!Q)
        steps.push(
          "Check the Tamil Nadu Waqf Board lands list for this survey.",
        );
    }
    if (!f.fmb)
      steps.push(
        "Get the FMB sketch and compare its measurements with the plot on the ground.",
      );
    steps.push(
      "Search court cases and confirm land use / approvals before paying an advance.",
    );
    const headline =
      sc.level === "HIGH"
        ? "Resolve the issues below before paying"
        : sc.level === "MEDIUM"
          ? "Proceed with caution"
          : "No blocking issue in the records checked";
    return {
      headline,
      summary: s.join(" "),
      to_confirm: toc,
      next_steps: steps,
      written_by: "",
    };
  }

  // ---------------- small pieces ----------------
  // Line icons (Form / Field style: 20px, no fill, 1.6 stroke, round caps)
  const ICONS = {
    plot: '<path d="M4 20 9 4l6 3 5-3-3 16-6-3z"/><path d="M9 4l2 13M15 7l-4 10"/>',
    coin: '<circle cx="12" cy="12" r="8"/><path d="M9 9h6M9 12h6M11 9c3 0 3 6-2 6l5 3"/>',
    road: '<path d="M8 3 5 21M16 3l3 18M12 4v3M12 10v3M12 16v3"/>',
    doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    ruler:
      '<path d="M4 16 16 4l4 4L8 20z"/><path d="M8 12l2 2M11 9l2 2M14 6l2 2"/>',
    spark:
      '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17v.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
    down: '<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  };
  const icon = (n, cls = "") =>
    `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
  const scoreBlock = (
    n,
    level,
  ) => `<div class="score ${level.toLowerCase()}"><div class="eyebrow">Risk score</div>
      <div class="sn">${n}<small>/100</small></div><div class="sl">${level} risk</div>
      <div class="sbar"><span style="width:${Math.min(100, n)}%"></span></div></div>`;
  const tag = (t, cls = "") => `<span class="tag ${cls}">${esc(t)}</span>`;
  // section: eyebrow + editorial H2 (last word in Georgia italic) + optional status tag
  const card = (ic, title, sub, body, badge = "") => {
    const w = title.split(" "),
      last = w.pop();
    return `<section class="rsec"><div class="sh"><div class="si">${icon(ic)}</div><div class="st">
      ${sub ? `<div class="eyebrow">${esc(sub)}</div>` : ""}<h2>${esc(w.join(" "))} <em>${esc(last)}</em></h2></div>
      ${badge ? `<div class="sb">${badge}</div>` : ""}</div><div class="sc">${body}</div></section>`;
  };
  const kv = (rows) =>
    `<dl class="kv">${rows
      .filter((r) => r[1] !== undefined && r[1] !== "")
      .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`)
      .join("")}</dl>`;
  const aregBody = (f) => {
    if (!f.areg)
      return notChecked(
        "land classification – fetch the A-Register (tile “Land type”) to see whether this is private, temple, water-body or poramboke land",
      );
    const A = f.areg.land || {},
      r = restrictedLabels(A);
    return (
      (r.length
        ? `<div class="alert bad"><b>Classified as ${esc(r.join(", "))}.</b> This kind of land usually cannot be sold privately.</div>`
        : "") +
      `<div class="src">Source: ${f.areg.source === "tslr" ? "TSLR extract (town land)" : "A-Register"}, Revenue Department (eservices.tn.gov.in) · read ${dmy(f.areg.when)}</div>` +
      kv([
        [
          "Reading",
          esc(
            {
              restricted: "Restricted land",
              private: "Private (ryotwari)",
              check: "Check the land type",
              unknown: "Not clear from the extract",
            }[A.verdict] || "–",
          ),
        ],
        [
          "Land types found",
          (A.labels || []).length
            ? esc(A.labels.join(", "))
            : "None of the watched types",
        ],
      ]) +
      `<div class="src">Read by matching words in the extract (e.g. கோவில், ஏரி, புறம்போக்கு). The irrigation source column is ignored. Confirm on the extract itself.</div>`
    );
  };
  const waterBody = (p) => {
    const W = p.water;
    if (!W || W.status === "not_loaded")
      return notChecked(
        "water bodies – the water bodies map is not loaded on this server (tools/build_water.py)" +
          (p.geometry ? "" : "; this plot is not on the map"),
      );
    const nm = (x) => esc(x.name ? `${x.name} (${x.kind})` : x.kind);
    return (
      (W.status === "inside"
        ? `<div class="alert bad"><b>The plot overlaps a water body.</b> Water bodies cannot be bought or built on.</div>`
        : "") +
      kv([
        [
          "Overlaps",
          (W.inside || []).length
            ? W.inside
                .map((x) => `${nm(x)}: ${fmt(x.overlap_m2)} m² (${x.pct}%)`)
                .join("<br>")
            : "None",
        ],
        [
          `Within ${W.near_m} m`,
          (W.near || []).length
            ? W.near.map((x) => `${nm(x)}: ${x.distance_m} m`).join("<br>")
            : "None",
        ],
        [
          "Nearest",
          W.nearest
            ? `${nm(W.nearest)}, ${W.nearest.distance_m} m`
            : "None within 500 m",
        ],
      ]) +
      ((W.inside || []).length && W.inside.every((x) => x.pct < 10)
        ? `<div class="src">The overlap is small; it can be the water map and the survey map not lining up. Check on the ground.</div>`
        : "") +
      `<div class="src">Source: ${esc(W.source)}. This is a map check, not a government record: small, dry or filled-in tanks can be missing and edges can be 5–20 m off. The A-Register / TSLR classification is the official answer.</div>`
    );
  };
  // Guideline value: from TNGIS (text) or tnreginet (table row); estimate = rate × map area
  const gvParse = (txt) => {
    const m = String(txt || "")
      .replace(/,/g, "")
      .match(
        /(?:rs\.?|₹)?\s*([\d.]+)\s*(?:\/|per)?\s*(sq\.?\s*ft|sq\.?\s*feet|sqft|sq\.?\s*m|sq\.?\s*mt|square\s*met(?:er|re)|acre|hect(?:are)?|cent|are)/i,
      );
    if (!m) return null;
    const u = m[2].toLowerCase().replace(/[\s.]/g, "");
    const perSqm =
      u.startsWith("sqf") || u.startsWith("sqfe")
        ? 10.7639
        : u.startsWith("sqm") || u.startsWith("square")
          ? 1
          : u.startsWith("acre")
            ? 1 / 4046.86
            : u.startsWith("hect")
              ? 1 / 10000
              : u.startsWith("cent")
                ? 1 / 40.4686
                : u === "are"
                  ? 1 / 100
                  : null;
    return perSqm ? { rate: +m[1], unit: m[2], perSqm } : null;
  };
  const gvFacts = (f) => {
    if (f.guideline?.status === "success" && f.guideline.best) {
      const b = f.guideline.best;
      return {
        from: "tnreginet",
        text: b.value_british || b.value_metric,
        alt: b.value_metric,
        cls: b.classification,
        eff: b.effective_from,
        survey: b.survey,
        exact: f.guideline.exact_subdiv,
        source: f.guideline.source,
        sd: f.guideline.stamp_duty_pct,
        rf: f.guideline.reg_fee_pct,
      };
    }
    if (f.tngis?.guideline)
      return {
        from: "tngis",
        text: f.tngis.guideline,
        source: "TNGIS Tamil Nilam – GI Viewer (G-Value)",
      };
    return null;
  };
  const gvBody = (p, f) => {
    const g = gvFacts(f);
    if (!g)
      return notChecked(
        "guideline value – the GI Viewer's G-Value or the “Guideline value” button (tnreginet, no captcha)",
      );
    const v = gvParse(g.text) || gvParse(g.alt);
    const sd = g.sd ?? 7,
      rf = g.rf ?? 2;
    const est = v && p.area_sqm ? v.rate * v.perSqm * p.area_sqm : null;
    return (
      kv([
        [
          "Guideline value",
          esc(g.text) + (g.alt && g.alt !== g.text ? ` · ${esc(g.alt)}` : ""),
        ],
        [
          "Survey row",
          g.survey
            ? esc(g.survey) +
              (g.exact === false ? " <small>(closest row)</small>" : "")
            : "",
        ],
        ["Land classification", esc(g.cls || "")],
        ["Effective from", esc(g.eff || "")],
        [
          "Estimated value of the plot",
          est
            ? `₹${fmt(est)} <small>(rate × ${fmt(p.area_sqm)} m² map area)</small>`
            : "",
        ],
        [`Stamp duty (${sd}%)`, est ? `₹${fmt((est * sd) / 100)}` : ""],
        [`Registration fee (${rf}%)`, est ? `₹${fmt((est * rf) / 100)}` : ""],
      ]) +
      `<div class="src">Source: ${esc(g.source)}. Duty and fee are charged on the higher of the sale price and the guideline value; the estimate uses the map area, not the recorded extent. Confirm the current fee on tnreginet.gov.in before registration.</div>`
    );
  };
  const NEAR_ORDER = [
    "school",
    "college",
    "hospital",
    "clinic",
    "bus_stand",
    "railway",
    "metro",
    "airport",
    "junction",
    "it_park",
    "rail_line",
    "metro_line",
  ];
  const kmTxt = (k) =>
    k < 1 ? `${Math.round(k * 1000)} m` : `${(+k).toFixed(1)} km`;
  const nearbyBody = (p) => {
    const N = p.nearby;
    if (!N || N.status === "not_loaded")
      return notChecked(
        "nearby places – the OpenStreetMap layer is not loaded on this server (tools/build_osm_layers.py nearby)",
      );
    const rows = NEAR_ORDER.filter((c) => N.places[c]).map((c) => [
      esc(N.places[c].label),
      N.places[c].items
        .map((i) => `${kmTxt(i.km)}${i.name ? " · " + esc(i.name) : ""}`)
        .join("<br>"),
    ]);
    return (
      kv(
        rows.length
          ? rows
          : [["Nearby", "Nothing mapped within the search radius"]],
      ) +
      `<div class="src">Source: ${esc(N.source)}. Straight-line distances, not road distances; OpenStreetMap can miss small or new places.</div>`
    );
  };
  // TNGIS N-Facility: official nearest facilities per category
  // order: schools, colleges, hospitals and health centres first, then the other offices
  const FAC_RANK = (k) =>
    /school/i.test(k)
      ? 0
      : /college(?!.*hospital)|universit/i.test(k)
        ? 1
        : /^hospitals?$/i.test(k.trim())
          ? 2
          : /medical college/i.test(k)
            ? 3
            : /district hospital/i.test(k)
              ? 4
              : /primary health/i.test(k)
                ? 5
                : /health/i.test(k)
                  ? 6
                  : 10;
  const facilitiesBody = (f, p) => {
    const fac = f.tngis?.facilities;
    if (!fac)
      return notChecked(
        "government facilities – part of the TNGIS GI Viewer step (Patta + FMB)",
      );
    const line = (name, km, i) =>
      i === 0 ? `<b>${esc(name)}</b> · ${km} km` : `${esc(name)} · ${km} km`;
    const rows = Object.entries(fac)
      .filter(([, v]) => v.length)
      .map(([k, v]) => ({
        rank: FAC_RANK(k),
        row: [esc(k), v.map((x, i) => line(x.name, x.km, i)).join("<br>")],
      })); // every place TNGIS lists
    // TNGIS has no college list: add colleges from the OpenStreetMap layer, right after schools
    const col = p?.nearby?.places?.college?.items || [];
    if (col.length)
      rows.push({
        rank: 1,
        row: [
          "Colleges / universities <small>(OpenStreetMap)</small>",
          col
            .map((x, i) =>
              line(x.name || "(name not mapped)", (+x.km).toFixed(2), i),
            )
            .join("<br>"),
        ],
      });
    rows.sort((a, b) => a.rank - b.rank); // stable: the rest keep TNGIS's order
    const sorted = rows.map((r) => r.row);
    const none = Object.entries(fac)
      .filter(([, v]) => !v.length)
      .map(([k]) => k);
    return (
      kv(sorted.length ? sorted : [["Facilities", "None listed"]]) +
      (none.length
        ? `<div class="src">None listed for: ${esc(none.join(", "))}.</div>`
        : "") +
      `<div class="src">Source: TNGIS Tamil Nilam – GI Viewer (N-Facility), read ${dmy(f.tngis.when)}. Distances as shown by TNGIS.</div>`
    );
  };
  const nuisanceBody = (p) => {
    const N = p.nearby;
    if (!N || N.status === "not_loaded")
      return notChecked(
        "landfills and industrial areas – the OpenStreetMap layer is not loaded",
      );
    const W = N.warnings || [];
    const lf = N.places.landfill?.items?.[0],
      ind = N.places.industrial?.items?.[0];
    return (
      (W.length
        ? `<div class="alert bad"><b>${W.map((w) => `${esc(w.label)} ${w.inside ? "touches the plot" : kmTxt(w.m / 1000) + " away"}`).join("; ")}.</b> Expect smell, dust, traffic or noise; check on site.</div>`
        : "") +
      kv([
        [
          "Nearest landfill / dump yard",
          lf
            ? `${kmTxt(lf.km)}${lf.name ? " · " + esc(lf.name) : ""}`
            : "None within 3 km",
        ],
        [
          "Nearest industrial area",
          ind
            ? `${kmTxt(ind.km)}${ind.name ? " · " + esc(ind.name) : ""}`
            : "None within 2 km",
        ],
      ]) +
      `<div class="src">Source: ${esc(N.source)}. A mapped industrial area is not a measure of pollution – check TNPCB for specific industries.</div>`
    );
  };
  const waqfBody = (f) => {
    const Q = f.waqf;
    if (!Q)
      return notChecked(
        "the Waqf Board lands list – use the “Waqf land” button (one captcha)",
      );
    const list = (Q.matches || []).length ? Q.matches : Q.check || [];
    return (
      (Q.status === "waqf"
        ? `<div class="alert bad"><b>This survey is listed as Waqf land.</b> Waqf property cannot be sold.</div>`
        : "") +
      kv([
        [
          "Result",
          {
            waqf: "Listed as Waqf land",
            check: "Possible entry – check",
            clear: "Not in the Waqf Lands List",
          }[Q.status] || "–",
        ],
        [
          "Searched",
          `${esc(Q.searched?.village || "")} · survey ${esc(Q.searched?.survey_no || "")}${Q.searched?.sub_division ? "/" + esc(Q.searched.sub_division) : ""}`,
        ],
        [
          "Coverage",
          `${Q.institutions_checked} of ${Q.institutions_found} Waqf institution(s) in the ${esc(Q.scope)}, ${Q.land_rows_read} land entries read${Q.capped ? " (list was long; not all checked)" : ""}`,
        ],
        ...list.map((m) => [
          esc(m.waqf_name_en || m.waqf_name || "Waqf institution"),
          `ID ${esc(m.waqf_id)} · ${esc(m.village || m.town)} · survey ${esc(m.survey)}${m.subdiv ? "/" + esc(m.subdiv) : ""}${m.extent ? " · " + esc(m.extent) : ""}${m.why ? " · " + esc(m.why) : ""}`,
        ]),
      ]) +
      `<div class="src">Source: ${esc(Q.source)} · checked ${dmy(Q.when)}. Only lands the Waqf Board has published are covered.</div>`
    );
  };
  const powerBody = (p) => {
    const P = p.power;
    if (!P || P.status === "not_loaded")
      return notChecked(
        "HT power lines – the power line map is not loaded on this server (tools/build_osm_layers.py)" +
          (p.geometry ? "" : "; this plot is not on the map"),
      );
    const nm = (x) =>
      `${x.kv ? x.kv + " kV " : ""}${esc(x.kind)}${x.name ? " – " + esc(x.name) : ""}`;
    return (
      (P.status === "crosses"
        ? `<div class="alert bad"><b>An HT power line passes over the plot.</b> No building under the line or inside its safety corridor.</div>`
        : "") +
      kv([
        [
          "Over the plot",
          (P.crosses || []).length
            ? P.crosses
                .map((x) => `${nm(x)}: about ${x.length_m} m`)
                .join("<br>")
            : "None",
        ],
        [
          "Towers on the plot",
          P.towers_on_plot ? String(P.towers_on_plot) : "None",
        ],
        [
          "Inside safety corridor",
          (P.corridor || []).length
            ? P.corridor
                .map(
                  (x) =>
                    `${nm(x)}: ${x.distance_m} m (corridor ~${x.corridor_m} m each side)`,
                )
                .join("<br>")
            : "None",
        ],
        [
          `Within ${P.look_m} m`,
          (P.near || []).length
            ? P.near.map((x) => `${nm(x)}: ${x.distance_m} m`).join("<br>")
            : "None",
        ],
      ]) +
      `<div class="src">Source: ${esc(P.source)}. Corridor widths are typical values by voltage; smaller 11 kV lines are often not mapped. Confirm with TANGEDCO / TANTRANSCO and on site.</div>`
    );
  };
  const burialBody = (p) => {
    const B = p.burial;
    if (!B || B.status === "not_loaded")
      return notChecked(
        "burial grounds – the burial ground map is not loaded on this server (tools/build_osm_layers.py)",
      );
    const nm = (x) => esc(x.name ? `${x.name} (${x.kind})` : x.kind);
    return (
      (B.status === "inside"
        ? `<div class="alert bad"><b>The plot overlaps a burial ground.</b></div>`
        : "") +
      kv([
        [
          "Overlaps",
          (B.inside || []).length
            ? B.inside
                .map((x) => `${nm(x)}: ${fmt(x.overlap_m2)} m² (${x.pct}%)`)
                .join("<br>")
            : "None",
        ],
        [
          `Within ${B.near_m} m`,
          (B.near || []).length
            ? B.near
                .map(
                  (x) =>
                    `${nm(x)}: ${x.distance_m ? x.distance_m + " m" : "touches the plot"}`,
                )
                .join("<br>")
            : "None",
        ],
      ]) +
      `<div class="src">Source: ${esc(B.source)}. Small village burial grounds can be missing from this map; the A-Register (மயானம் / சுடுகாடு) is the official record.</div>`
    );
  };
  const tasmacBody = (p) => {
    const T = p.tasmac;
    if (!T || T.status === "not_loaded")
      return notChecked(
        "TASMAC shop distance: the TASMAC shop list is not loaded on this server (tools/build_tasmac.py)",
      );
    const n = T.nearest;
    const where = (x) =>
      x.on_plot ? "on the plot" : `${kmText(x.distance_m)} ${esc(x.direction)}`;
    const shop = (x) =>
      `Shop ${esc(x.no)}${x.mall ? " (mall)" : ""} · ${esc(x.taluk)} taluk${x.address ? "<br>" + esc(x.address) : ""}`;
    const w = T.within,
      o = T.other.within_1000,
      u = T.unlocated_trading_in_district;
    const notCounted = [
      o
        ? `${o} closed, not-trading or unconfirmed shop${o === 1 ? "" : "s"} within 1 km`
        : "",
      u
        ? `${u} operating shop${u === 1 ? "" : "s"} in this district with no published position`
        : "",
    ]
      .filter(Boolean)
      .join("<br>");
    return (
      (n && n.conf !== "ok"
        ? `<div class="alert"><b>The mapped position of the nearest shop is in doubt:</b> ${n.warn.map((x) => esc(x)).join("; ")}. Its distance may be wrong; confirm on site.</div>`
        : "") +
      kv([
        [
          "Nearest operating shop",
          n
            ? `<b>${where(n)}</b> · ${shop(n)}`
            : `None within ${T.look_m / 1000} km`,
        ],
        ...(T.nearby || [])
          .slice(1)
          .map((x, i) => [
            `Next nearest (${i + 2})`,
            `${where(x)} · ${shop(x)}${x.conf !== "ok" ? " · position in doubt" : ""}`,
          ]),
        [
          "Operating shops within",
          `500 m: <b>${w["500"]}</b> · 1 km: <b>${w["1000"]}</b> · 2 km: <b>${w["2000"]}</b> · 5 km: <b>${w["5000"]}</b>`,
        ],
        ["Not counted", notCounted || undefined],
        [
          "Positions in doubt",
          T.uncertain
            ? `${T.uncertain} shop${T.uncertain === 1 ? "" : "s"} within ${T.uncertain_m / 1000} km ${T.uncertain === 1 ? "has" : "have"} a position in doubt, so the counts above may be off`
            : undefined,
        ],
      ]) +
      `<div class="src">Source: ${esc(T.source)}. ${esc(T.note)} Confirm on site before relying on a distance.</div>`
    );
  };
  const gwBody = (p) => {
    const G = p.groundwater;
    if (!G || G.status === "not_loaded")
      return notChecked(
        "groundwater – the CGWB well data is not loaded on this server (tools/build_groundwater.py)",
      );
    if (G.status !== "ok")
      return `<div class="src">${esc(G.note || "No well nearby")}</div>`;
    return (
      kv([
        [
          "Average depth to water",
          `${G.avg_depth_m} m below ground (${esc(G.band)})`,
        ],
        ...G.wells.map((w, i) => [
          `Well ${i + 1} · ${w.distance_km} km`,
          `${w.depth_m} m${w.date ? " on " + esc(w.date) : ""}${w.change_m == null ? "" : ` · ${w.change_m > 0 ? "fell" : "rose"} ${Math.abs(w.change_m)} m ${esc(w.change_note)}`}`,
        ]),
      ]) +
      `<div class="src">Source: ${esc(G.source)}. Regional observation wells, not a reading on this plot.</div>`
    );
  };
  const notChecked = (what) =>
    `<div class="nc"><b>Not checked</b> ${esc(what)}. Shown here so a gap is not read as a clean result.</div>`;

  // plot sketch: the plot and its neighbours, drawn from the map's own boundaries
  async function sketch(p) {
    const ring0 = (
      p.geometry.type === "Polygon"
        ? p.geometry.coordinates
        : p.geometry.coordinates[0]
    )[0];
    let [x0, y0, x1, y1] = [180, 90, -180, -90];
    ring0.forEach(([x, y]) => {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    });
    const pad = Math.max(x1 - x0, y1 - y0) * 0.9 + 0.0004;
    const bb = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
    let feats = [];
    try {
      const r = await fetch(`/api/parcels?bbox=${bb.join(",")}`);
      feats = (await r.json()).features || [];
    } catch (e) {
      /* draw the plot alone */
    }
    if (!feats.some((f) => f.id === p.id))
      feats.push({
        id: p.id,
        properties: { s: p.survey_no },
        geometry: p.geometry,
      });
    const W = 520,
      H = 360,
      k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    const sx = W / ((bb[2] - bb[0]) * k),
      sy = H / (bb[3] - bb[1]),
      sc = Math.min(sx, sy);
    const X = (x) => (x - bb[0]) * k * sc + (W - (bb[2] - bb[0]) * k * sc) / 2,
      Y = (y) => H - (y - bb[1]) * sc - (H - (bb[3] - bb[1]) * sc) / 2;
    const paths = [],
      labels = [];
    for (const f of feats) {
      const polys =
        f.geometry.type === "Polygon"
          ? [f.geometry.coordinates]
          : f.geometry.coordinates;
      const d = polys
        .map((poly) =>
          poly
            .map(
              (r) =>
                "M" +
                r
                  .map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`)
                  .join("L") +
                "Z",
            )
            .join(""),
        )
        .join("");
      const me = f.id === p.id;
      paths.push(`<path d="${d}" class="${me ? "me" : "nb"}"/>`);
      const r0 = polys[0][0];
      let cx = 0,
        cy = 0;
      r0.forEach(([x, y]) => {
        cx += x;
        cy += y;
      });
      cx = X(cx / r0.length);
      cy = Y(cy / r0.length);
      if (cx > 8 && cx < W - 8 && cy > 8 && cy < H - 8)
        labels.push(
          `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" class="${me ? "lme" : "lnb"}">${esc(f.properties?.s ?? "")}</text>`,
        );
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="sketch"><rect width="${W}" height="${H}" class="bg"/>${paths.join("")}${labels.join("")}
      <g transform="translate(${W - 28},26)"><path d="M0,-14 L6,4 L0,0 L-6,4Z" class="na"/><text y="16" class="nt">N</text></g></svg>`;
  }

  // ---------------- ownership: Patta owner + EC transfers ----------------
  const TRANSFER =
    /sale|conveyance|gift|settlement|partition|release|will|exchange|கிரய|தான|செட்டில்|பாக/i;
  const nameKey = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(
        /\b(s\/o|d\/o|w\/o|son of|daughter of|wife of|mr|mrs|ms|smt|thiru|tmt)\b\.?/g,
        " ",
      )
      .replace(/[^a-z஀-௿ ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  function namesMatch(a, b) {
    const A = new Set(
        nameKey(a)
          .split(" ")
          .filter((w) => w.length > 2),
      ),
      B = nameKey(b)
        .split(" ")
        .filter((w) => w.length > 2);
    return B.some((w) => A.has(w));
  }
  function ownership(f) {
    const pattaOwner = f.patta?.fields?.["Owner(s)"] || "";
    const entries = f.loans?.entries || [];
    const transfers = entries.filter(
      (e) =>
        e.kind !== "loan" &&
        e.kind !== "loan closed" &&
        TRANSFER.test(e.nature || ""),
    );
    const named = transfers.filter((e) => e.claimant || e.executant);
    const last = named[named.length - 1] || null;
    return {
      pattaOwner,
      transfers,
      named,
      last,
      ecNames: named.length > 0,
      match:
        pattaOwner && last?.claimant
          ? namesMatch(pattaOwner, last.claimant)
          : null,
    };
  }

  function ownershipBody(f) {
    const o = ownership(f);
    if (!f.patta && !f.ec)
      return notChecked(
        "ownership – fetch or upload the Patta (current owner) or the EC (owner history)",
      );
    let h = "";
    h += kv([
      [
        "Owner as per Patta",
        o.pattaOwner
          ? esc(o.pattaOwner)
          : f.patta
            ? "Not read from the Patta"
            : "Patta not checked",
      ],
      [
        "Latest transfer in EC",
        o.last
          ? `${esc(o.last.nature)} ${esc(o.last.doc_no)} (${esc(o.last.date || "")}): ${esc(o.last.executant || "?")} → <b>${esc(o.last.claimant || "?")}</b>`
          : f.ec
            ? o.transfers.length
              ? `${o.transfers.length} transfer(s) found, but names were not read`
              : "No sale, gift or settlement in this EC"
            : "EC not checked",
      ],
      [
        "Patta and EC agree",
        o.match === null
          ? "–"
          : o.match
            ? "Yes – the Patta owner is the buyer in the latest transfer"
            : "<b>No – the Patta owner is not the buyer in the latest EC transfer</b>",
      ],
    ]);
    if (o.match === false)
      h += `<div class="alert bad"><b>Owner mismatch.</b> The Patta is in a different name from the latest buyer in the EC. The Patta may not be updated (mutation pending), or a sale is not registered. Confirm before paying.</div>`;
    if (o.named.length)
      h += `<h4>Ownership chain from the EC</h4><table class="tb"><tr><th>Doc no</th><th>Date</th><th>Type</th><th>From</th><th>To</th></tr>
      ${o.named.map((e) => `<tr><td>${esc(e.doc_no)}</td><td>${esc(e.date)}</td><td>${esc(e.nature)}</td><td>${esc(e.executant || "–")}</td><td>${esc(e.claimant || "–")}</td></tr>`).join("")}</table>`;
    else if (f.ec && o.transfers.length)
      h += `<div class="nc"><b>Names not read</b> The EC's ${o.transfers.length} transfer(s) are listed under the EC section without names. Set EC_USE_AI=true in fetcher/.env to read names (they go to the AI provider), or check the EC PDF.</div>`;
    h += `<div class="m">Owner names are shown on this report only. They are not sent to the AI that writes the summary.</div>`;
    return h;
  }

  // ---------------- the report ----------------
  async function open(opts = {}) {
    // opts.parcel/opts.facts: report from an uploaded document only (plot not on the map)
    const p = opts.parcel || getParcel();
    if (!p) return alert("Click a plot on the map first.");
    const f = opts.facts || getFacts() || {};
    const onMap = !!p.geometry;
    // Docs.runReport fetches what is missing (EC + loans, then Patta) and comes back here with force.
    if (
      !opts.force &&
      !opts.parcel &&
      typeof Docs !== "undefined" &&
      Docs.runReport
    ) {
      Docs.runReport();
      return;
    }
    const sc = score(p, f);
    const t = ruleText(p, f, sc);
    const now = new Date();
    const rid = `LV-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${onMap ? p.id : "DOC" + String(now.getTime()).slice(-5)}`;
    const ec = f.ec,
      L = f.loans,
      rw = p.road_widening;
    const title = `Survey ${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""}, ${p.village}`;
    const sqft = p.area_sqm * 10.7639,
      acres = p.area_sqm / 4046.86;

    // checked & clear / still open
    const clear = [],
      open = [];
    if (rw)
      (rw.status === "clear" ? clear : open).push(
        rw.status === "clear"
          ? [
              "No NH widening corridor on this survey",
              "NH centre lines + notices",
            ]
          : [
              rw.status === "notified"
                ? "Named in a road acquisition notice"
                : `Inside ${rw.corridor.map((h) => h.road).join(", ")} widening corridor`,
              "Road widening check",
            ],
      );
    if (ec && L) {
      if (L.open_loans)
        open.push([
          `${L.open_loans} loan(s) with no release in the EC`,
          "Encumbrance certificate",
        ]);
      else
        clear.push([
          ec.nil
            ? "Nil EC – no registered documents in the period"
            : "No open loan in the EC",
          `EC ${dmy(ec.from)} – ${dmy(ec.to)}`,
        ]);
      if (years(ec.from, ec.to) >= 30)
        clear.push([
          `EC covers ${years(ec.from, ec.to)} years`,
          `${ec.sro} SRO`,
        ]);
      else
        open.push([
          `EC covers only ${years(ec.from, ec.to)} years (30 recommended)`,
          `${ec.sro} SRO`,
        ]);
    } else
      open.push(["Encumbrance certificate not fetched", "tnreginet.gov.in"]);
    if (onMap)
      clear.push(["Boundary found on the TNGIS cadastral map", "TNGIS"]);
    else
      open.push([
        "Plot not on the map: boundary, area and road widening not checked",
        "This district is not loaded in PlotChoice",
      ]);
    (f.patta ? clear : open).push(
      f.patta
        ? [
            f.patta.source === "upload"
              ? "Patta read from the uploaded file"
              : f.patta.source === "tslr"
                ? "TSLR extract read (town land)"
                : f.patta.source === "tngis"
                  ? "Patta read from TNGIS GI Viewer"
                  : "Patta read from eservices",
            "Revenue Department",
          ]
        : ["Patta not read", "eservices.tn.gov.in or upload"],
    );
    if (p.water && p.water.status !== "not_loaded")
      (p.water.status === "clear" ? clear : open).push(
        p.water.status === "clear"
          ? [
              "No mapped water body on or next to the plot (map can miss small or dry tanks)",
              "Water bodies map",
            ]
          : [
              p.water.status === "inside"
                ? "Plot overlaps a water body"
                : `Within ${p.water.near_m} m of a water body`,
              "Water bodies map",
            ],
      );
    (f.fmb ? clear : open).push(
      f.fmb
        ? ["FMB sketch fetched", "Survey & Settlement Dept"]
        : ["FMB sketch not fetched", "eservices.tn.gov.in"],
    );
    {
      const o = ownership(f);
      if (o.match === true)
        clear.push(["Patta owner is the latest buyer in the EC", "Patta + EC"]);
      else if (o.match === false)
        open.push([
          "Patta owner differs from the latest buyer in the EC",
          "Patta + EC",
        ]);
    }
    open.push([
      "Court cases, land use and approvals not checked by this tool",
      "—",
    ]);

    const verdictCls =
      sc.level === "HIGH" ? "bad" : sc.level === "MEDIUM" ? "warn" : "good";
    const verdictIcon = sc.level === "LOW" ? icon("check") : icon("alert");

    // EC section
    let ecBody;
    if (!ec)
      ecBody = notChecked(
        "the encumbrance certificate was not fetched for this plot",
      );
    else {
      const yrs = years(ec.from, ec.to),
        docs = L?.entries || [],
        loans = L?.loans || [];
      const mismatch = !String(ec.survey)
        .split(/[ ,]+/)
        .filter(Boolean)
        .some(
          (x) =>
            x.split("/")[0].trim().toUpperCase() ===
            String(p.survey_no).trim().toUpperCase(),
        );
      ecBody =
        (mismatch
          ? `<div class="alert warn"><b>This EC was searched for survey ${esc(ec.survey)}, but this plot is survey ${esc(p.survey_no)}.</b> Fetch the EC again for this survey before relying on it.</div>`
          : "") +
        `<div class="src">${
          ec.source === "upload"
            ? `Source: EC uploaded by the user (“${esc(ec.filename || "file")}”), issued by the Tamil Nadu Registration Department`
            : "Source: Tamil Nadu Registration Department (tnreginet.gov.in)"
        }${ec.sro ? ` · ${esc(ec.sro)} SRO` : ""}${ec.reg_district ? ", " + esc(ec.reg_district) : ""}${ec.reg_village ? ` · village “${esc(ec.reg_village)}”` : ""}</div>
        <div class="stats"><div><b>${yrs}</b><span>Years covered</span></div><div><b>${docs.length}</b><span>Documents</span></div>
          <div><b>${loans.length}</b><span>Loans found</span></div><div class="${L?.open_loans ? "sbad" : "sgood"}"><b>${L?.open_loans ?? "–"}</b><span>Open loans</span></div></div>
        <p class="lead">${
          ec.nil
            ? `TNREGINET returned: “${esc(ec.message || "No Documents registered during the Search Period.")}” for survey ${esc(ec.survey)} from ${dmy(ec.from)} to ${dmy(ec.to)}.`
            : `EC searched for survey ${esc(ec.survey)}${ec.subdiv ? "/" + esc(ec.subdiv) : ""} from ${dmy(ec.from)} to ${dmy(ec.to)}. ${esc(L?.verdict || "")}`
        }</p>
        ${
          loans.length
            ? `<h4>Mortgage details</h4><table class="tb"><tr><th>Doc no</th><th>Date</th><th>Type</th><th>Lender</th><th>Amount</th><th>Status</th></tr>
          ${loans
            .map(
              (
                l,
              ) => `<tr><td>${esc(l.doc_no)}</td><td>${esc(l.date)}</td><td>${esc(l.nature)}</td><td>${esc(l.claimant || "–")}</td><td>${l.amount ? "₹" + esc(l.amount) : "–"}</td>
          <td>${l.status === "open" ? tag("Open", "bad") : tag("Released · " + l.closed_by.join(", "), "ok")}</td></tr>`,
            )
            .join("")}</table>`
            : ""
        }
        ${
          docs.length
            ? `<h4>Transaction details</h4><table class="tb"><tr><th>Doc no</th><th>Date</th><th>Type</th><th>From</th><th>To</th><th>Consideration</th></tr>
          ${docs.map((d) => `<tr><td>${esc(d.doc_no)}</td><td>${esc(d.date)}</td><td>${esc(d.nature)}</td><td>${esc(d.executant || "–")}</td><td>${esc(d.claimant || "–")}</td><td>${d.amount ? "₹" + esc(d.amount) : "–"}</td></tr>`).join("")}</table>`
            : ""
        }
        ${L?.unmatched_closers?.length ? `<div class="nc">Receipts/releases that name no loan in this EC (may close a loan registered before the EC period): ${esc(L.unmatched_closers.join(", "))}</div>` : ""}
        ${ec.download_url ? `<div class="noprint"><a class="text-link" href="${esc(ec.download_url)}" target="_blank">Open the EC PDF</a></div>` : ""}
        <div class="m">EC read by ${esc(aiLabel(L?.method))}. A loan counts as released only when a receipt/release in this EC names its document number.</div>`;
    }

    // road widening section
    let rwBody;
    if (!rw)
      rwBody = notChecked(
        onMap
          ? "road widening"
          : "road widening – it needs the plot's boundary on the map, and this district is not loaded",
      );
    else if (rw.status === "notified")
      rwBody =
        `<div class="alert bad"><b>Notified for road acquisition</b></div>` +
        rw.notices
          .map(
            (n) =>
              `<div class="row">Survey <b>${esc(n.survey_no)}</b> · ${esc(n.project || "")} · ${esc(n.act_section || "")} · ${esc(n.notification_no || "")} (${esc(n.date || "")})${n.area_to_acquire_m2 ? ` · <b>${fmt(n.area_to_acquire_m2)} m²</b> to acquire` : ""}</div>`,
          )
          .join("");
    else if (rw.status === "corridor")
      rwBody = `<div class="alert warn"><b>Inside a highway widening corridor (modelled)</b></div><table class="tb"><tr><th>Road</th><th>From centre line</th><th>Inside 60 m ROW</th><th>Inside 45 m ROW</th></tr>${rw.corridor.map((h) => `<tr><td>${esc(h.road)}</td><td>${h.distance_m} m</td><td>${fmt(h.area_60_m2)} m² (${h.pct_60}%)</td><td>${fmt(h.area_45_m2)} m²</td></tr>`).join("")}</table><div class="m">${esc(rw.method || "")}</div>`;
    else
      rwBody = `<div class="alert good"><b>No national-highway widening corridor on this survey</b></div>${rw.nearest_nh ? `<div class="row">Nearest national highway: ${esc(rw.nearest_nh.road)}, ${(rw.nearest_nh.distance_m / 1000).toFixed(1)} km away</div>` : ""}`;
    if (rw)
      rwBody += `<div class="src">Checked: ${esc((rw.sources_checked || []).join(" · "))}. State highways and master-plan roads are not included yet.</div>`;

    // patta / fmb
    let pattaBody = notChecked(
      "patta / chitta (eservices.tn.gov.in limits how often it can be read)",
    );
    if (f.patta) {
      const fl = Object.entries(f.patta.fields || {});
      const pm =
        (f.patta.surveys || []).length &&
        !f.patta.surveys.some(
          (x) =>
            String(x).split("/")[0].trim().toUpperCase() ===
            String(p.survey_no).trim().toUpperCase(),
        );
      pattaBody =
        (pm
          ? `<div class="alert warn"><b>This Patta lists survey ${esc(f.patta.surveys.join(", "))}, but this plot is survey ${esc(p.survey_no)}.</b> Check the right Patta was used.</div>`
          : "") +
        `<div class="src">${f.patta.source === "upload" ? `Source: Patta uploaded by the user (“${esc(f.patta.filename || "file")}”)` : f.patta.source === "tslr" ? "Source: TSLR extract – Town Survey Land Register (eservices.tn.gov.in)" : f.patta.source === "tngis" ? "Source: TNGIS Tamil Nilam – GI Viewer (Revenue records)" : "Source: Revenue Department (eservices.tn.gov.in)"} · read ${dmy(f.patta.when)}</div>` +
        (fl.length ? kv(fl.map(([k, v]) => [k, esc(v)])) : "") +
        ((f.patta.rows || []).filter((r) => Array.isArray(r) && r.length > 2)
          .length
          ? `<table class="tb">${f.patta.rows
              .filter((r) => r.length > 2)
              .map(
                (r, i) =>
                  `<tr>${r.map((c) => (i === 0 && f.patta.source === "upload" ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join("")}</tr>`,
              )
              .join("")}</table>`
          : "") +
        (f.tngis?.guideline
          ? `<div class="src"><b>Guideline value (TNGIS):</b> ${esc(f.tngis.guideline.replace(/\s+/g, " ").slice(0, 300))}</div>`
          : "") +
        (f.patta.view_url
          ? `<div class="noprint"><a class="text-link" href="${esc(f.patta.view_url)}" target="_blank">Open the Patta view</a></div>`
          : "");
    }
    const fmbBody = f.fmb
      ? `<div class="src">Source: Survey & Settlement Department${f.fmb.source === "tngis" ? " (via TNGIS GI Viewer)" : ""} · fetched ${dmy(f.fmb.when)}</div><div class="noprint"><a class="text-link" href="${esc(f.fmb.pdf_url)}" target="_blank">Open the FMB sketch</a></div>`
      : notChecked("FMB sketch");

    const html = `
    <div class="rbar noprint"><div class="brand">Plot<span class="slash">Choice</span></div>
      <span id="rAi" class="ai">${icon("spark")} AI is writing the summary…</span>
      <button type="button" class="circle" id="rTheme" aria-pressed="false" aria-label="Switch to dark theme">${icon("sun")}</button>
      <button type="button" class="btn btn-blue" onclick="window.print()">${icon("down")}Download PDF</button>
    </div>
    <div class="paper">
      <div class="hero">
        <div class="hl">
          <div class="eyebrow">PlotChoice land report · ${esc(p.district || "district not stated")} · Tamil Nadu</div>
          <h1>Survey ${esc(p.survey_no)}${p.subdiv ? "/" + esc(p.subdiv) : ""}, <em>${esc(p.village)}.</em></h1>
          <p class="intro">S.No. ${esc(p.survey_no)}${p.subdiv ? "/" + esc(p.subdiv) : ""}, ${esc(p.village)} village${p.all_surveys && p.all_surveys.includes(",") ? ` (surveys ${esc(p.all_surveys)})` : ""}${p.taluk ? `, ${esc(p.taluk)} taluk` : ""}${p.district ? `, ${esc(p.district)} district` : ""}. Built from ${onMap ? "government records" : "the uploaded document only (plot not on the map)"} on ${now.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.</p>
          <div class="facts"><div><span>Area</span>${onMap ? `<b>${fmt(sqft)} sq ft</b><i>${acres.toFixed(2)} acre</i>` : `<b>–</b><i>not on the map</i>`}</div>
            <div><span>Village</span><b>${esc(p.village)}</b><i>${onMap ? "LGD " + esc(p.lgd) : "from the document"}</i></div>
            <div><span>Taluk</span><b>${esc(p.taluk)}</b><i>${esc(p.district)}</i></div>
            <div><span>Report</span><b>${rid.slice(3)}</b><i>Reference</i></div></div>
        </div>
        ${scoreBlock(sc.total, sc.level)}
      </div>

      <div class="bars">${sc.cats
        .map(
          (
            c,
          ) => `<div class="bar"><div class="bt"><span>${esc(c.name)}</span><i>${esc(c.note)}</i><b>${c.pts}<small>/${c.max}</small></b></div>
          <div class="bk"><div style="width:${((c.pts / c.max) * 100).toFixed(0)}%" class="${c.pts === 0 ? "z" : c.pts / c.max > 0.6 ? "h" : ""}"></div></div></div>`,
        )
        .join("")}</div>

      <section class="verdict ${verdictCls}"><div class="vi">${verdictIcon}</div><div>
        <div class="eyebrow">Verdict</div><h2 id="rHead">${esc(t.headline)}</h2><p id="rSum">${esc(t.summary)}</p>
        <div class="m">Automated report from government records. It has not been reviewed or signed by an advocate.</div></div></section>

      <section class="rsec"><div class="sh"><div class="si">${icon("spark")}</div><div class="st"><div class="eyebrow">What the records show</div><h2>Land <em>analysis</em></h2></div>
        <div class="sb">${tag(sc.level + " risk", verdictCls)}${tag(clear.length + " passed")}${tag(open.length + " open", "warn")}</div></div>
        <div class="sc"><h4>To confirm <span class="cnt" id="rTocN">${t.to_confirm.length}</span></h4><div id="rToc">${tocHtml(t.to_confirm)}</div></div></section>

      <section class="rsec"><div class="two">
        <div><h4>Checked and clear <span class="cnt">${clear.length}</span></h4><ul class="ok">${clear.map(([a, b]) => `<li>${icon("check")}<div><b>${esc(a)}</b><span>${esc(b)}</span></div></li>`).join("")}</ul></div>
        <div><h4>Still open <span class="cnt">${open.length}</span></h4><ul class="no">${open.map(([a, b]) => `<li>${icon("alert")}<div><b>${esc(a)}</b><span>${esc(b)}</span></div></li>`).join("")}</ul></div>
      </div></section>

      ${
        onMap
          ? card(
              "plot",
              "Property identification",
              "Plot details and location",
              `<div class="two">
        ${kv([
          [
            "Survey number",
            esc(p.survey_no) +
              (f.tngis?.info?.subdiv
                ? "/" +
                  esc(f.tngis.info.subdiv) +
                  " <small>(sub-division from TNGIS)</small>"
                : p.subdiv
                  ? "/" + esc(p.subdiv)
                  : ""),
          ],
          [
            "ULPIN",
            f.tngis?.info?.ulpin
              ? esc(f.tngis.info.ulpin) +
                " <small>(unique land parcel ID)</small>"
              : "",
          ],
          ["Village", `${esc(p.village)} <small>LGD ${esc(p.lgd)}</small>`],
          ["Taluk", esc(p.taluk)],
          ["District", esc(p.district)],
          [
            "Revenue codes",
            p.rev_codes?.district
              ? `${esc(p.rev_codes.district)} / ${esc(p.rev_codes.taluk)} / ${esc(p.rev_codes.village)}`
              : "",
          ],
          [
            "Area (map)",
            `${fmt(p.area_sqm)} m² · ${fmt(sqft)} sq ft · ${acres.toFixed(2)} acre · ${(acres * 100).toFixed(1)} cents`,
          ],
          ["Centre point", esc(p.centroid.join(", "))],
          ["Neighbouring surveys", esc((p.neighbours || []).join(", ") || "–")],
        ])}
        <figure class="sk"><div id="rSketch">Drawing the plot…</div><figcaption>Plot and neighbouring surveys · TNGIS boundaries</figcaption></figure></div>
        <div class="m">Boundary and area are from the TNGIS digital cadastral map. They are an aid, not legal proof, and may differ from the recorded extent.</div>`,
              tag("TNGIS"),
            )
          : card(
              "plot",
              "Property identification",
              "From the uploaded document",
              `
        ${kv([
          [
            "Survey number",
            esc(p.survey_no) + (p.subdiv ? "/" + esc(p.subdiv) : ""),
          ],
          [
            "All surveys in the document",
            p.all_surveys && p.all_surveys.includes(",")
              ? esc(p.all_surveys)
              : "",
          ],
          [
            "Village",
            esc(p.village || "–") +
              (p.village_en ? ` <small>(${esc(p.village_en)})</small>` : ""),
          ],
          ["Taluk", esc(p.taluk || "–")],
          ["District", esc(p.district || "–")],
          ["Registration office", p.sro ? esc(p.sro) + " SRO" : ""],
        ])}
        ${notChecked("boundary, area and neighbouring surveys – this plot's district is not loaded on the PlotChoice map")}`,
              tag("Not on map", "grey"),
            )
      }

      ${card("coin", "Encumbrance certificate analysis", ec ? `Survey ${ec.survey} · ${dmy(ec.from)} – ${dmy(ec.to)}` : "Registration Department", ecBody, ec ? (L?.open_loans ? tag("Open loan", "bad") : tag("Clear", "ok")) : tag("Not checked", "grey"))}
      ${card("road", "Road widening check", "National highways and acquisition notices", rwBody, rw ? (rw.status === "clear" ? tag("Clear", "ok") : rw.status === "corridor" ? tag("Corridor", "warn") : tag("Notified", "bad")) : tag("Not checked", "grey"))}
      ${card(
        "doc",
        "Ownership check",
        "Patta owner and EC transfers",
        ownershipBody(f),
        (() => {
          const o = ownership(f);
          return o.match === false
            ? tag("Mismatch", "bad")
            : o.match
              ? tag("Agrees", "ok")
              : f.patta || f.ec
                ? tag("Partial", "warn")
                : tag("Not checked", "grey");
        })(),
      )}
      ${card("doc", "Patta / Chitta", "Revenue Department: owner, extent and land type", pattaBody, f.patta ? tag("Read", "ok") : tag("Not checked", "grey"))}
      ${card(
        "doc",
        "Land classification",
        "A-Register: private, government, temple or water body",
        aregBody(f),
        (() => {
          const v = f.areg?.land?.verdict;
          return v === "restricted"
            ? tag("Restricted", "bad")
            : v === "private"
              ? tag("Private", "ok")
              : f.areg
                ? tag("Confirm", "warn")
                : tag("Not checked", "grey");
        })(),
      )}
      ${card(
        "plot",
        "Water bodies",
        "Tanks, ponds, lakes, rivers and canals on or near the plot",
        waterBody(p),
        (() => {
          const st = p.water?.status;
          return st === "inside"
            ? tag("Overlap", "bad")
            : st === "near"
              ? tag("Nearby", "warn")
              : st === "clear"
                ? tag("None mapped", "ok")
                : tag("Not checked", "grey");
        })(),
      )}
      ${card("coin", "Guideline value & registration cost", "Government rate for this survey", gvBody(p, f), gvFacts(f) ? tag("Read", "ok") : tag("Not checked", "grey"))}
      ${card(
        "doc",
        "Waqf Board lands",
        "Tamil Nadu Waqf Board – Waqf Lands List",
        waqfBody(f),
        (() => {
          const st = f.waqf?.status;
          return st === "waqf"
            ? tag("Waqf land", "bad")
            : st === "check"
              ? tag("Check", "warn")
              : st === "clear"
                ? tag("Not listed", "ok")
                : tag("Not checked", "grey");
        })(),
      )}
      ${card(
        "road",
        "HT power lines",
        "Overhead lines and towers over or near the plot",
        powerBody(p),
        (() => {
          const st = p.power?.status;
          return st === "crosses"
            ? tag("Over plot", "bad")
            : st === "corridor"
              ? tag("Corridor", "bad")
              : st === "near"
                ? tag("Nearby", "warn")
                : st === "clear"
                  ? tag("None mapped", "ok")
                  : tag("Not checked", "grey");
        })(),
      )}
      ${card(
        "plot",
        "Burial grounds",
        "Cemeteries, burial grounds and crematoria near the plot",
        burialBody(p),
        (() => {
          const st = p.burial?.status;
          return st === "inside"
            ? tag("Overlap", "bad")
            : st === "near"
              ? tag("Nearby", "warn")
              : st === "clear"
                ? tag("None mapped", "ok")
                : tag("Not checked", "grey");
        })(),
      )}
      ${card("plot", "Nearby government facilities", "Schools, colleges, hospitals, then police, fire, taluk office… (TNGIS)", facilitiesBody(f, p), f.tngis?.facilities ? tag("Official", "ok") : tag("Not checked", "grey"))}
      ${card("plot", "Location & connectivity", "Nearest schools, hospitals, transport, IT parks", nearbyBody(p), p.nearby?.status === "ok" ? tag("Mapped", "ok") : tag("Not checked", "grey"))}
      ${card("plot", "Nuisance & pollution", "Landfills / dump yards and industrial areas nearby", nuisanceBody(p), p.nearby?.status !== "ok" ? tag("Not checked", "grey") : (p.nearby.warnings || []).length ? tag("Nearby", "warn") : tag("None close", "ok"))}
      ${card(
        "plot",
        "TASMAC shops",
        "Distance to the nearest TASMAC retail shops",
        tasmacBody(p),
        (() => {
          const T = p.tasmac;
          return !T || T.status === "not_loaded"
            ? tag("Not checked", "grey")
            : T.status === "none_near"
              ? tag("None mapped near", "ok")
              : tag(
                  T.nearest.on_plot ? "On the plot" : kmText(T.nearest.distance_m),
                  T.nearest.distance_m <= 500 ? "warn" : "ok",
                );
        })(),
      )}
      ${card("arrow", "Groundwater", "Depth to water at the nearest CGWB wells", gwBody(p), p.groundwater?.status === "ok" ? tag(p.groundwater.band || "Read", p.groundwater.band === "deep" || p.groundwater.band === "very deep" ? "warn" : "ok") : tag("Not checked", "grey"))}
      ${card("ruler", "Field measurement sketch", "FMB", fmbBody, f.fmb ? tag("Fetched", "ok") : tag("Not checked", "grey"))}

      <section class="rsec"><div class="sh"><div class="si">${icon("arrow")}</div><div class="st"><div class="eyebrow">Before you pay</div><h2>Recommended <em>next steps</em></h2></div></div>
        <div class="sc"><ol class="steps" id="rSteps">${t.next_steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div></section>

      <div class="disc"><div class="wm">Plot<span class="slash">Choice</span></div>
        <p><b>Important.</b> This is an automated PlotChoice report built from government websites (TNGIS, tnreginet.gov.in, eservices.tn.gov.in) and public highway and TASMAC shop data at the time shown above.
        It is not a legal opinion. Checks marked “Not checked” were not done. Confirm every finding with the original records and a property advocate before paying.</p>
        <div class="m" id="rBy">Summary wording: rules (no AI).</div></div>
    </div>`;

    // The report is a complete page of its own. It is previewed in a modal (iframe) and can be
    // opened in a new window or printed to PDF from there.
    const docTitle = `PlotChoice – Land report – ${title}`;
    const css = await reportCss();
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${location.origin}/">
      <meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(docTitle)}</title>
      <style>${css}\nhtml,body{margin:0;background:#f5f3ee}#landReport{display:block}body.inModal #landReport .rbar{display:none}</style></head>
      <body class="reportOpen inModal"><div id="landReport" data-theme="${initialTheme()}">${html}</div>
      <script>(function(){var r=document.getElementById("landReport"),b=document.getElementById("rTheme");
        function set(t){r.dataset.theme=t;if(b){b.setAttribute("aria-pressed",t==="dark");b.setAttribute("aria-label",t==="dark"?"Switch to light theme":"Switch to dark theme");}}
        set(r.dataset.theme);if(b)b.onclick=function(){var t=r.dataset.theme==="dark"?"light":"dark";set(t);try{localStorage.setItem("ff-atlas-theme",t)}catch(e){}};})();<\/script></body></html>`;

    const m = modal();
    m.title.textContent = title;
    m.ai.className = "rm-ai";
    m.ai.innerHTML = `${icon("spark")} AI is writing the summary…`;
    m.el.style.display = "flex";
    document.body.classList.add("rmOpen");
    currentTitle = docTitle;
    const doc = await new Promise((res) => {
      m.frame.onload = () => res(m.frame.contentDocument);
      m.frame.srcdoc = page;
    });
    const $d = (id) => doc.getElementById(id);
    doc.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });

    if (onMap)
      sketch(p)
        .then((svg) => {
          if ($d("rSketch")) $d("rSketch").innerHTML = svg;
        })
        .catch(() => {
          if ($d("rSketch")) $d("rSketch").textContent = "";
        });

    // AI summary
    try {
      const r = await fetch("/api/docs/report/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facts: factsForAI(p, f, sc) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok)
        throw new Error(
          typeof j.detail === "string" ? j.detail : `HTTP ${r.status}`,
        );
      if (!$d("rSum")) return;
      if (j.headline) $d("rHead").textContent = j.headline;
      if (j.summary) $d("rSum").textContent = j.summary;
      if (j.to_confirm?.length) {
        $d("rToc").innerHTML = tocHtml(j.to_confirm);
        $d("rTocN").textContent = j.to_confirm.length;
      }
      if (j.next_steps?.length)
        $d("rSteps").innerHTML = j.next_steps
          .map((x) => `<li>${esc(x)}</li>`)
          .join("");
      const by = `${icon("spark")} Summary written by ${esc(j.written_by)}`;
      $d("rAi").innerHTML = by;
      $d("rAi").className = "ai done";
      m.ai.innerHTML = by;
      m.ai.className = "rm-ai done";
      $d("rBy").textContent =
        `Summary wording: written by ${j.written_by} from the facts in this report (no owner names were sent). Scores and checks are computed by rules.`;
    } catch (e) {
      if (!$d("rAi")) return;
      const off = `${icon("spark")} AI summary unavailable – standard wording`;
      $d("rAi").innerHTML = off;
      $d("rAi").className = "ai off";
      $d("rAi").title = e.message;
      m.ai.innerHTML = off;
      m.ai.className = "rm-ai off";
      m.ai.title = e.message;
      $d("rBy").textContent =
        `Summary wording: rules (AI unavailable: ${e.message}).`;
    }
  }

  // ---------------- the preview modal ----------------
  let cssText = null,
    modalEls = null,
    currentTitle = "";
  async function reportCss() {
    if (cssText !== null) return cssText;
    try {
      cssText = await (await fetch("report.css")).text();
    } catch (e) {
      cssText = "";
    }
    return cssText;
  }

  function modal() {
    if (modalEls) return modalEls;
    const el = document.createElement("div");
    el.id = "rModal";
    el.innerHTML = `<div class="rm-box" role="dialog" aria-modal="true" aria-labelledby="rmTitle">
        <div class="rm-head">
          <div class="rm-t"><div class="rm-brand">Plot<span>Choice</span></div><div class="rm-sub"><span class="rm-eb">Land report</span> <span id="rmTitle"></span></div></div>
          <span class="rm-ai" id="rmAi"></span>
          <button type="button" class="rm-btn line" id="rmOpen">${icon("open")}Open in new window</button>
          <button type="button" class="rm-btn blue" id="rmPdf">${icon("down")}Download PDF</button>
          <button type="button" class="rm-x" id="rmClose" aria-label="Close">${icon("close")}</button>
        </div>
        <iframe id="rmFrame" title="Land report preview"></iframe>
      </div>`;
    document.body.appendChild(el);
    modalEls = {
      el,
      title: el.querySelector("#rmTitle"),
      ai: el.querySelector("#rmAi"),
      frame: el.querySelector("#rmFrame"),
    };
    el.addEventListener("click", (e) => {
      if (e.target === el) close();
    });
    el.querySelector("#rmClose").onclick = close;
    el.querySelector("#rmPdf").onclick = downloadPdf;
    el.querySelector("#rmOpen").onclick = openWindow;
    return modalEls;
  }

  function snapshot() {
    const d = modalEls?.frame.contentDocument;
    if (!d) return "";
    return (
      "<!doctype html>\n" +
      d.documentElement.outerHTML.replace(
        'class="reportOpen inModal"',
        'class="reportOpen"',
      )
    );
  }

  function openWindow() {
    const html = snapshot();
    if (!html) return;
    const w = window.open("", "_blank");
    if (!w) {
      alert(
        "The browser blocked the new window. Allow pop-ups for this page and try again.",
      );
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  function downloadPdf() {
    const fw = modalEls?.frame.contentWindow;
    if (!fw) return;
    const old = document.title;
    document.title = currentTitle; // Chrome suggests this as the PDF file name
    fw.focus();
    fw.print();
    setTimeout(() => {
      document.title = old;
    }, 1000);
  }

  function tocHtml(items) {
    if (!items.length)
      return `<div class="m">Nothing specific to confirm from the records checked.</div>`;
    return items
      .map(
        (i) =>
          `<div class="toc"><div class="tt"><b>${esc(i.title)}</b>${tag("Record", "tint")}</div><p>${esc(i.detail)}</p>${i.source ? `<div class="src">Source: ${esc(i.source)}</div>` : ""}</div>`,
      )
      .join("");
  }

  function initialTheme() {
    try {
      const t = localStorage.getItem("ff-atlas-theme");
      if (t === "light" || t === "dark") return t;
    } catch (e) {
      /* storage off */
    }
    return window.matchMedia &&
      matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function close() {
    if (modalEls) {
      modalEls.el.style.display = "none";
      modalEls.frame.srcdoc = "";
    }
    document.body.classList.remove("rmOpen");
  }

  function init(parcelGetter, factsGetter) {
    getParcel = parcelGetter;
    getFacts = factsGetter;
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modalEls?.el.style.display === "flex") close();
    });
  }
  return { init, open, close, _score: score };
})();
