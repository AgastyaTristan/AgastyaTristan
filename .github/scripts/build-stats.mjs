// Builds assets/stats.svg: a glowing stats + streak card.
// Run by .github/workflows/stats.yml once a day. Needs GITHUB_TOKEN in the environment.
import { writeFileSync } from "node:fs";

const LOGIN = process.env.STATS_USER || "AgastyaTristan";
const OUT = process.env.STATS_OUT || "assets/stats.svg";

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${process.env.GITHUB_TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-stats",
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) {
    console.error(JSON.stringify(json.errors || json));
    process.exit(1);
  }
  return json.data;
}

const { user } = await gql(
  `query($login: String!) {
    user(login: $login) {
      createdAt
      pullRequests { totalCount }
      issues { totalCount }
      repositoriesContributedTo(contributionTypes: [COMMIT, ISSUE, PULL_REQUEST, REPOSITORY]) { totalCount }
      contributionsCollection { totalCommitContributions }
    }
  }`,
  { login: LOGIN },
);

// Every contribution day since the account was created. Past years are fetched
// one at a time; the last 12 months come from the default calendar, which ends
// on today in the user's own timezone.
const now = new Date();
const byDate = new Map();
const calendarQuery = (args) => `query($login: String!${args ? ", $from: DateTime!, $to: DateTime!" : ""}) {
  user(login: $login) {
    contributionsCollection${args ? "(from: $from, to: $to)" : ""} {
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}`;
const addDays = (d) => {
  for (const w of d.user.contributionsCollection.contributionCalendar.weeks)
    for (const day of w.contributionDays) byDate.set(day.date, day);
};
for (let y = new Date(user.createdAt).getUTCFullYear(); y < now.getUTCFullYear(); y++) {
  const from = new Date(Date.UTC(y, 0, 1)).toISOString();
  const to = new Date(Date.UTC(y, 11, 31, 23, 59, 59)).toISOString();
  addDays(await gql(calendarQuery(true), { login: LOGIN, from, to }));
}
addDays(await gql(calendarQuery(false), { login: LOGIN }));
const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

const total = days.reduce((s, d) => s + d.contributionCount, 0);
const firstDay = days.find((d) => d.contributionCount > 0)?.date ?? days[0].date;

let longest = { len: 0, start: null, end: null };
let run = { len: 0, start: null };
for (const d of days) {
  if (d.contributionCount > 0) {
    if (run.len === 0) run.start = d.date;
    run.len++;
    if (run.len > longest.len) longest = { len: run.len, start: run.start, end: d.date };
  } else run = { len: 0, start: null };
}
// Today may still be empty, so the current streak may end yesterday.
let i = days.length - 1;
if (days[i].contributionCount === 0) i--;
const current = { len: 0, start: null, end: days[i]?.date };
for (; i >= 0 && days[i].contributionCount > 0; i--) {
  current.len++;
  current.start = days[i].date;
}

const thisYear = now.getUTCFullYear();
const fmt = (iso, forceYear = false) => {
  const d = new Date(iso + "T00:00:00Z");
  const opts = { month: "short", day: "numeric", timeZone: "UTC" };
  if (forceYear || d.getUTCFullYear() !== thisYear) opts.year = "numeric";
  return d.toLocaleDateString("en-US", opts);
};
const range = (s) => (s.len === 0 ? "No streak yet" : s.start === s.end ? fmt(s.start) : `${fmt(s.start)} - ${fmt(s.end)}`);

const rows = [
  ["history", "Total Commits (last year)", user.contributionsCollection.totalCommitContributions],
  ["pr", "Total PRs", user.pullRequests.totalCount],
  ["issue", "Total Issues", user.issues.totalCount],
  ["repo", "Contributed to (last year)", user.repositoriesContributedTo.totalCount],
];

const ICONS = {
  history:
    '<path d="M1.643 3.143.427 1.927A.25.25 0 0 0 0 2.104V5.75c0 .138.112.25.25.25h3.646a.25.25 0 0 0 .177-.427L2.715 4.215a6.5 6.5 0 1 1-1.18 4.458.75.75 0 1 0-1.493.154 8.001 8.001 0 1 0 1.6-5.684ZM7.75 4a.75.75 0 0 1 .75.75v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5A.75.75 0 0 1 7.75 4Z"/>',
  pr: '<path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"/>',
  issue:
    '<path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"/><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z"/>',
  repo: '<path d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.25.25 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/>',
};

const PINK = "#FF8FB8";
const W = 840;
const H = 236;

const rowSvg = rows
  .map(([icon, label, value], k) => {
    const y = 96 + k * 34;
    return `<g class="row" style="animation-delay:${150 + k * 110}ms">
      <g transform="translate(32 ${y - 13})" class="icon">${ICONS[icon]}</g>
      <text x="60" y="${y}" class="rlabel">${label}:</text>
      <text x="330" y="${y}" class="rval glow" text-anchor="end">${value}</text>
      <text x="330" y="${y}" class="rval" text-anchor="end">${value}</text>
    </g>`;
  })
  .join("");

// Streak panel: three columns on the right
const c1 = 470;
const c2 = 620;
const c3 = 770;
const ringY = 104;
const R = 42;
const circ = (2 * Math.PI * R).toFixed(1);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub stats for ${LOGIN}: ${rows.map(([, l, v]) => `${l} ${v}`).join(", ")}. ${total} total contributions, current streak ${current.len} days, longest streak ${longest.len} days.">
  <defs>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${PINK}" stop-opacity=".7"/>
      <stop offset=".5" stop-color="#7C8BC9" stop-opacity=".25"/>
      <stop offset="1" stop-color="${PINK}" stop-opacity=".6"/>
    </linearGradient>
    <radialGradient id="haze" cx=".74" cy=".4" r=".55">
      <stop offset="0" stop-color="${PINK}" stop-opacity=".08"/>
      <stop offset="1" stop-color="${PINK}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="haze2" cx=".12" cy="0" r=".5">
      <stop offset="0" stop-color="#7C8BC9" stop-opacity=".08"/>
      <stop offset="1" stop-color="#7C8BC9" stop-opacity="0"/>
    </radialGradient>
    <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
  </defs>
  <style>
    text { font-family: "Segoe UI", Ubuntu, -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif; }
    .title { font-size: 21px; font-weight: 700; fill: ${PINK}; }
    .title.glow { filter: url(#blur); }
    .icon { fill: #8E9CD8; }
    .rlabel { font-size: 14px; font-weight: 600; fill: #C3C9D6; }
    .rval { font-size: 15px; font-weight: 700; fill: #FFE3EE; }
    .rval.glow { fill: ${PINK}; filter: url(#soft); opacity: .45; }
    .big { font-size: 30px; font-weight: 700; fill: #FFE3EE; }
    .big.glow { fill: ${PINK}; filter: url(#blur); }
    .slabel { font-size: 13px; fill: #C3C9D6; }
    .slabel.hot { font-weight: 700; fill: ${PINK}; }
    .dates { font-size: 11px; fill: #8B949E; }
    .sep { stroke: #8B949E; stroke-opacity: .22; }
    .pulse { animation: pulse 3.2s ease-in-out infinite; }
    @keyframes pulse { 0%, 100% { opacity: .25; } 50% { opacity: .5; } }
  </style>

  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="#0F0E17" stroke="url(#edge)"/>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="url(#haze)"/>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="url(#haze2)"/>

  <text x="32" y="54" class="title glow pulse">Activity</text>
  <text x="32" y="54" class="title">Activity</text>
  ${rowSvg}

  <line x1="${(c1 + c2) / 2}" y1="40" x2="${(c1 + c2) / 2}" y2="${H - 40}" class="sep"/>
  <line x1="${(c2 + c3) / 2}" y1="40" x2="${(c2 + c3) / 2}" y2="${H - 40}" class="sep"/>

  <g class="col" style="animation-delay:200ms">
    <text x="${c1}" y="${ringY + 10}" class="big glow pulse" text-anchor="middle">${total}</text>
    <text x="${c1}" y="${ringY + 10}" class="big" text-anchor="middle">${total}</text>
    <text x="${c1}" y="${ringY + 52}" class="slabel" text-anchor="middle">Total Contributions</text>
    <text x="${c1}" y="${ringY + 76}" class="dates" text-anchor="middle">${fmt(firstDay, true)} - Present</text>
  </g>

  <g class="col" style="animation-delay:320ms">
    <circle cx="${c2}" cy="${ringY}" r="${R}" fill="none" stroke="${PINK}" stroke-width="4" filter="url(#blur)" class="pulse"/>
    <circle cx="${c2}" cy="${ringY}" r="${R}" fill="none" stroke="${PINK}" stroke-width="4.5" stroke-linecap="round" class="ring" transform="rotate(-90 ${c2} ${ringY})"/>
    <circle cx="${c2}" cy="${ringY - R}" r="11" fill="#0F0E17"/>
    <path transform="translate(${c2 - 8} ${ringY - R - 10}) scale(1.05)" fill="${PINK}" d="M8 0c.9 2.6 3 4.2 4.2 6.3 1.3 2.3.9 5.4-1.1 7.1A5.4 5.4 0 0 1 2.4 12C.8 9.9 1.2 6.9 3 5.1c.2 1.2.8 2.1 1.8 2.6C4.6 4.8 6 2.1 8 0Zm.1 8.3c-.5 1.3-1.9 2-1.9 3.6a1.9 1.9 0 0 0 3.8 0c0-1.5-1.3-2.3-1.9-3.6Z"/>
    <text x="${c2}" y="${ringY + 11}" class="big glow pulse" text-anchor="middle">${current.len}</text>
    <text x="${c2}" y="${ringY + 11}" class="big" text-anchor="middle">${current.len}</text>
    <text x="${c2}" y="${ringY + 72}" class="slabel hot" text-anchor="middle">Current Streak</text>
    <text x="${c2}" y="${ringY + 94}" class="dates" text-anchor="middle">${range(current)}</text>
  </g>

  <g class="col" style="animation-delay:440ms">
    <text x="${c3}" y="${ringY + 10}" class="big glow pulse" text-anchor="middle">${longest.len}</text>
    <text x="${c3}" y="${ringY + 10}" class="big" text-anchor="middle">${longest.len}</text>
    <text x="${c3}" y="${ringY + 52}" class="slabel" text-anchor="middle">Longest Streak</text>
    <text x="${c3}" y="${ringY + 76}" class="dates" text-anchor="middle">${range(longest)}</text>
  </g>
</svg>
`;

writeFileSync(OUT, svg);
console.log(`wrote ${OUT}: total=${total} current=${current.len} (${range(current)}) longest=${longest.len} (${range(longest)}) ${rows.map(([, l, v]) => `${l}=${v}`).join(", ")}`);
