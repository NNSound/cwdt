const CWDT_THRESHOLDS = [
     0,
     // lvl 1 to 10
     528, 583, 661, 725, 812, 897, 1003, 1107, 1221, 1354,
     // lvl 11 to 20
     1485, 1635, 1804, 1980, 2184, 2394, 2621, 2874, 3142, 3272,
     // lvl 21+
     3580, 3950, 4350, 4780, 5240, 5730, 6250, 6800, 7380, 7990
];

const SWEET_SPOT_COUNT = 5;
let lastSweetSpotContextKey = null;

// This function shall run once after both the HTML and JavaScript finished loading
// It doesn't need to wait for images etc (as body.onLoad would do)
function init() {
     // All input elements shall trigger recalculation when changed
     for (const e of document.getElementsByTagName("input")) {
          e.addEventListener("change", checkEverything);
          e.addEventListener("input", checkEverything);
     }
     for (const e of document.getElementsByTagName("select")) {
          e.addEventListener("change", checkEverything);
     }
     const sweetSpotBtn = document.getElementById("calcSweetSpotBtn");
     if (sweetSpotBtn) {
          sweetSpotBtn.addEventListener("click", calculateSweetSpots);
     }
     checkEverything();
}
if (document.readyState === "loading") {
     document.addEventListener("DOMContentLoaded", init);
} else {
     init();
}

// Collects all values entered into a <form>
function readFormElements(formid) {
     const values = {};
     const form = document.getElementById(formid);
     for (const input of form.elements) {
          const name = input.name;
          if (!name) continue;

          if (input instanceof HTMLInputElement) {
               if (input.type === "radio" && !input.checked) continue;
               const value = Number(input.value);
               values[name] = value;
          }
          else if (input instanceof HTMLSelectElement) {
               const value = Number(input.value);
               values[name] = value;
          }
     }
     return values;
}

function output(elementname, contents, color) {
     const e = document.getElementById(elementname);
     if (!e) return;
     if (typeof contents === 'number') {
          // If this is a number, round down to two decimal places
          contents = Math.floor(contents * 100) / 100;
     }
     e.innerText = contents;
     if (color) {
          e.style.color = color;
          e.style.fontWeight = "900";
     }
     else {
          e.style.color = "";
          e.style.fontWeight = "";
     }
}

function checkEverything() {
     checkLoop();
     checkFlask();
}

// Calculates whether the loop works
function checkLoop() {
     const {
          forbiddenRite,
          life,
          energyShield,
          chaosRes,
          ringCount,
          ringDamage,
          SummonSkeletonLevel,
          CWDTLevel,
          CWDTQuality,
          ward
     } = readFormElements("loopForm");

     let skeletonCount = 2;
     if (SummonSkeletonLevel >= 11) skeletonCount++;
     if (SummonSkeletonLevel >= 21) skeletonCount++;
     if (SummonSkeletonLevel >= 31) skeletonCount++;

     let healthlost = 0;

     const oneSkeletonDamage = ringCount * ringDamage;
     const skeletonDamage = oneSkeletonDamage * skeletonCount;
     output("skelDamage", skeletonDamage);
     output("skelDamage2", skeletonCount);
     if (oneSkeletonDamage > ward) {
          healthlost += (oneSkeletonDamage - ward) * skeletonCount;
          output("skelDamage3", oneSkeletonDamage, "yellow");
     } else {
          output("skelDamage3", oneSkeletonDamage);
     }

     const frDamage = forbiddenRite * (life * 0.4 + energyShield * 0.25) * (1 - (chaosRes / 100));
     if (frDamage > ward) {
          healthlost += (frDamage - ward);
          output("frDamage", frDamage, "yellow");
     } else {
          output("frDamage", frDamage);
     }

     const totalDamage = skeletonDamage + frDamage;

     const gemMulti = Math.floor(CWDTQuality / 2);
     const threshold = CWDT_THRESHOLDS[CWDTLevel] * (1 - gemMulti / 100);

     output("totalDamage2", threshold);

     if (totalDamage >= threshold) {
          output("totalDamage", totalDamage);
          output("status", "LOOP WORKS", "lime");
     } else {
          output("totalDamage", totalDamage, "red");
          output("status", "LOOP FAILS", "red");
     }

     if (healthlost > 500) {
          output("healthlost", healthlost, "red");
     } else if (healthlost > 0) {
          output("healthlost", healthlost, "yellow");
     } else {
          output("healthlost", "NONE", "lime");
     }

     const incDmgTaken_skel = ward / oneSkeletonDamage;
     const incDmgTaken_fr = ward / frDamage;
     const incDmgTaken = Math.min(incDmgTaken_skel, incDmgTaken_fr) - 1;
     const incDmgTaken_percent = Math.floor(incDmgTaken * 100);
     if (incDmgTaken >= 0) {
          output("incDmgTaken", incDmgTaken_percent + "%");
     }
     else {
          output("incDmgTaken", "none", "yellow");
     }
}

// 計算藥水充能獲取、消耗與持續時間（統一採用 PoE 整數無條件捨去機制，並避免浮點誤差）
function computeFlaskParams({
     ascCharges,
     flaskCount,
     charms,
     charges,
     duration,
     reduced,
     olduration,
     olused,
     olmaxcharges
}) {
     const base5 = Math.max(0, 4 * (5 - flaskCount));
     const base3 = Math.max(0, ascCharges + charms);
     const flaskChargesEvery5Seconds = Math.floor((base5 * (100 + charges)) / 100);
     const flaskChargesEvery3Seconds = Math.floor((base3 * (100 + charges)) / 100);
     const flaskChargesConsumed = Math.floor((olused * (100 - reduced)) / 100);
     const flaskDuration = (olduration * (100 + duration)) / 100;
     const flaskDuration_ticks = Math.floor((Math.round(olduration * 1000) * (100 + duration) * 30) / 100000);
     const flaskMaxCharges = olmaxcharges;

     return {
          flaskChargesEvery3Seconds,
          flaskChargesEvery5Seconds,
          flaskMaxCharges,
          flaskChargesConsumed,
          flaskDuration,
          flaskDuration_ticks
     };
}

// 取得影響甜蜜點結果的條件簽章（排除 charges 與 duration，方便使用者照表格填入數值驗證）
function getSweetSpotContextKey(params) {
     return [
          params.ascCharges,
          params.flaskCount,
          params.charms,
          params.reduced,
          params.olduration,
          params.olused,
          params.olmaxcharges,
          params.flaskenchant
     ].join("|");
}

// Calculates flask uptime
function checkFlask() {
     const params = readFormElements("flaskForm");
     const {
          flaskChargesEvery3Seconds,
          flaskChargesEvery5Seconds,
          flaskMaxCharges,
          flaskChargesConsumed,
          flaskDuration,
          flaskDuration_ticks
     } = computeFlaskParams(params);

     // 若影響甜蜜點的基礎條件已變更，清除過期的甜蜜點顯示
     if (lastSweetSpotContextKey !== null && getSweetSpotContextKey(params) !== lastSweetSpotContextKey) {
          const table = document.getElementById("sweetSpotTable");
          const msg = document.getElementById("sweetSpotMsg");
          if (table) table.style.display = "none";
          if (msg) msg.innerText = "";
          lastSweetSpotContextKey = null;
     }

     const result = simulateFlask({
          flaskChargesEvery3Seconds,
          flaskChargesEvery5Seconds,
          flaskMaxCharges,
          flaskChargesConsumed,
          flaskDuration_ticks
     }, params.flaskenchant);
     if (result === "works") {
          output("fstatus", "FLASK WORKS!", "lime");
     } else if (result === "30min") {
          output("fstatus", "Stable for at least 30 min", "yellow");
     } else {
          const seconds = result / 30;
          output("fstatus", "Fails after " + seconds.toFixed(1) + "s", "red");
     }

     const flaskChargesPerSecond = (flaskChargesEvery5Seconds / 5) + (flaskChargesEvery3Seconds / 3);
     const flaskChargesUsedPerSecond = flaskDuration > 0 ? flaskChargesConsumed / flaskDuration : 0;
     if (flaskChargesUsedPerSecond <= 0) {
          output("fuptime", "-");
     } else {
          const uptime = flaskChargesPerSecond / flaskChargesUsedPerSecond;
          const uptime_percent = Math.floor(uptime * 100 * 100) / 100;
          output("fuptime", uptime_percent.toFixed(2) + "%");
     }
}


function simulateFlask({
     flaskChargesEvery3Seconds,
     flaskChargesEvery5Seconds,
     flaskMaxCharges,
     flaskChargesConsumed,
     flaskDuration_ticks
}, use_when_full) {
     // We simulate the flask usage over a period of time
     // The time here is in server ticks (30 ticks per second)
     const three_seconds = 3 * 30;
     const five_seconds = 5 * 30;

     // 防護無效數值或持續時間為 0，避免迴圈 tick 無法前進而卡死
     if (
          !Number.isFinite(flaskDuration_ticks) || flaskDuration_ticks <= 0 ||
          !Number.isFinite(flaskMaxCharges) || flaskMaxCharges <= 0 ||
          !Number.isFinite(flaskChargesConsumed) || flaskChargesConsumed < 0 ||
          flaskChargesConsumed > flaskMaxCharges
     ) {
          // Flask cannot be used; fails after 0 ticks
          return 0;
     }

     // current status of the flask
     let currentCharges = flaskMaxCharges;
     let flaskExpiresOnTick = 0;
     // Start the loop
     let tick = 0;
     for (; ;) {
          // Add flask charges
          if (tick % three_seconds === 0) {
               currentCharges = currentCharges + flaskChargesEvery3Seconds;
          }
          if (tick % (5 * 30) === 0) {
               currentCharges = currentCharges + flaskChargesEvery5Seconds;
          }
          // Charges can never overflow the flask
          currentCharges = Math.min(flaskMaxCharges, currentCharges);

          // If we get back to full charges at any multiple of 15 seconds, we have a stable loop
          if (tick > 0 && tick % (3 * 5 * 30) === 0 && currentCharges === flaskMaxCharges) {
               return "works";
          }

          if (use_when_full && currentCharges === flaskMaxCharges) {
               currentCharges = currentCharges - flaskChargesConsumed;
               flaskExpiresOnTick = tick + flaskDuration_ticks;
          }

          // See if the flask expired
          if (tick >= flaskExpiresOnTick) {
               if (!use_when_full && currentCharges >= flaskChargesConsumed) {
                    // We ignore Pathfinder's chance to not consume flask charges: it is random and cannot be relied on
                    currentCharges = currentCharges - flaskChargesConsumed;
                    flaskExpiresOnTick = tick + flaskDuration_ticks;
               } else {
                    return tick;
               }
          }

          // As a performance optimization, skip ahead to the next tick where something interesting happens
          const next_3s_tick = Math.ceil((tick + 1) / three_seconds) * three_seconds;
          const next_5s_tick = Math.ceil((tick + 1) / five_seconds) * five_seconds;
          let next_tick = Math.min(next_3s_tick, next_5s_tick, flaskExpiresOnTick);
          // Skip ahead
          tick = next_tick;

          // To prevent infinite loops, bail out after 30 minutes
          if (tick >= 30 * 60 * 30) {
               return "30min";
          }
     }
}

// 依據 PoE 整數無條件捨去機制，搜尋目前藥水設定下 1~5 個最佳甜蜜點（持續時間增加% 與 充能獲取%）
function findFlaskSweetSpots(params) {
     const {
          ascCharges,
          flaskCount,
          charms,
          reduced,
          olduration,
          olused,
          olmaxcharges,
          flaskenchant
     } = params;

     const base5 = Math.max(0, 4 * (5 - flaskCount));
     const base3 = Math.max(0, ascCharges + charms);
     const consumed = Math.floor((olused * (100 - reduced)) / 100);

     if (
          !Number.isFinite(olduration) || olduration <= 0 ||
          !Number.isFinite(olmaxcharges) || olmaxcharges <= 0 ||
          !Number.isFinite(olused) || olused <= 0 ||
          !Number.isFinite(consumed) || consumed <= 0 ||
          consumed > olmaxcharges ||
          (base5 === 0 && base3 === 0)
     ) {
          return [];
     }

     // 預先篩選出 0~300% 之間會讓 Math.floor 充能數跳檔的候選值，加速計算且維持精確
     const candidateCharges = [0];
     let prev5 = Math.floor(base5);
     let prev3 = Math.floor(base3);
     for (let c = 1; c <= 300; c++) {
          const cur5 = Math.floor((base5 * (100 + c)) / 100);
          const cur3 = Math.floor((base3 * (100 + c)) / 100);
          if (cur5 !== prev5 || cur3 !== prev3) {
               candidateCharges.push(c);
               prev5 = cur5;
               prev3 = cur3;
          }
     }

     const findMinCharges = (durationPercent) => {
          const ticks = Math.floor((Math.round(olduration * 1000) * (100 + durationPercent) * 30) / 100000);
          if (ticks <= 0) return -1;
          for (const c of candidateCharges) {
               const res = simulateFlask({
                    flaskChargesEvery3Seconds: Math.floor((base3 * (100 + c)) / 100),
                    flaskChargesEvery5Seconds: Math.floor((base5 * (100 + c)) / 100),
                    flaskMaxCharges: olmaxcharges,
                    flaskChargesConsumed: consumed,
                    flaskDuration_ticks: ticks
               }, flaskenchant);
               if (res === "works" || res === "30min") {
                    return c;
               }
          }
          return -1;
     };

     const minDur = 50;
     const maxDur = 150;
     const breakpoints = [];
     let bestSoFar = Infinity;
     let baseline = null;

     for (let d = minDur; d <= maxDur; d++) {
          const found = findMinCharges(d);
          if (found === -1) continue;

          if (bestSoFar === Infinity) {
               bestSoFar = found;
               if (d === minDur) {
                    baseline = { duration: d, charges: found, drop: 0 };
               } else {
                    // 從無解首次變為可維持的關鍵門檻
                    breakpoints.push({ duration: d, charges: found, drop: 301 - found });
               }
          } else if (found < bestSoFar) {
               breakpoints.push({ duration: d, charges: found, drop: bestSoFar - found });
               bestSoFar = found;
          }
     }

     if (breakpoints.length === 0 && baseline) {
          // 若 50% 時已達最低充能（例如 0%），往前確認最小可行持續時間
          if (baseline.charges === 0) {
               for (let d = 0; d < minDur; d++) {
                    if (findMinCharges(d) === 0) {
                         baseline = { duration: d, charges: 0, drop: 0 };
                         break;
                    }
               }
          }
          return [baseline];
     }

     // 依省下的充能獲取幅度選出前 5 大甜蜜點，再依持續時間由低到高排序方便對照
     breakpoints.sort((a, b) => b.drop - a.drop || a.charges - b.charges);
     const topSpots = breakpoints.slice(0, SWEET_SPOT_COUNT);
     topSpots.sort((a, b) => a.duration - b.duration);
     return topSpots;
}

// 點擊「計算甜蜜點」按鈕時更新甜蜜點表格
function calculateSweetSpots() {
     const params = readFormElements("flaskForm");
     const sweetSpots = findFlaskSweetSpots(params);
     const table = document.getElementById("sweetSpotTable");
     const msg = document.getElementById("sweetSpotMsg");

     lastSweetSpotContextKey = getSweetSpotContextKey(params);

     for (let i = 1; i <= SWEET_SPOT_COUNT; i++) {
          const spot = sweetSpots[i - 1];
          const durCell = document.getElementById("ss-dur-" + i);
          const chgCell = document.getElementById("ss-chg-" + i);
          if (durCell) durCell.innerText = spot ? spot.duration + "%" : "-";
          if (chgCell) chgCell.innerText = spot ? spot.charges + "%" : "-";
     }

     if (msg) {
          msg.innerText = sweetSpots.length === 0
               ? "目前條件在 50%~150% 持續時間與 0%~300% 充能獲取內無法維持"
               : "";
     }

     if (table) {
          table.style.display = "table";
     }
}
