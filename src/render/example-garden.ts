// A self-contained landscape plan for the Lovelace card picker.
export const exampleGardenCanvas = { width: 525, height: 472 };

const garden = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 525 472" width="525" height="472">
  <defs>
    <pattern id="lawn" width="62" height="62" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
      <rect width="62" height="62" fill="#92ad77"/><rect width="31" height="62" fill="#99b47d"/>
    </pattern>
    <pattern id="stone" width="42" height="26" patternUnits="userSpaceOnUse">
      <rect width="42" height="26" fill="#d9d2bc"/><path d="M0 0h42M0 13h42M12 0v13m21 0v13" fill="none" stroke="#c4bba5"/>
    </pattern>
    <pattern id="roof" width="8" height="10" patternUnits="userSpaceOnUse">
      <rect width="8" height="10" fill="#526261"/><path d="M0 0v10" stroke="#637372" stroke-width="2"/>
    </pattern>
    <g id="tree">
      <ellipse cx="5" cy="7" rx="27" ry="25" fill="#3a513e" opacity=".25"/>
      <path d="M-24-6Q-29-19-15-22Q-6-32 6-25Q24-28 24-13Q37-3 26 9Q25 25 10 23Q-2 33-14 22Q-32 20-25 5Q-31 0-24-6Z" fill="#577e5d"/>
      <path d="M-24-8Q-22-21-13-20Q-4-30 5-23Q19-25 20-15Q30-5 17 4Q14 17 0 12Q-15 21-19 8Q-27 4-24-8Z" fill="#70966b"/>
      <path d="M-18-10q1-8 10-9m7 0q5-4 11 0" fill="none" stroke="#92ac7c" stroke-width="3" stroke-linecap="round"/>
    </g>
    <g id="plant"><circle r="8" fill="#486c55"/><circle cx="-2" cy="-2" r="6" fill="#79956b"/></g>
  </defs>
  <rect width="525" height="472" fill="#576d56"/>
  <rect x="8" y="8" width="509" height="456" rx="3" fill="url(#lawn)" stroke="#cfbd98" stroke-width="5"/>
  <path d="M11 13h503v38q-43-23-109 3t-136-7Q197 23 132 49T11 72Z" fill="#616e4b"/>
  <path d="M36 40Q82 47 129 28T252 27T381 32T489 25" fill="none" stroke="#afbe88" stroke-width="11" stroke-dasharray="2 13" stroke-linecap="round"/>
  <path d="M8 310h110q26 0 26 27v126H8Z" fill="url(#stone)"/>
  <path d="M130 342C163 285 201 300 224 263" fill="none" stroke="#c8c3aa" stroke-width="19" stroke-dasharray="13 8"/>
  <path d="M11 346h81v117H11Z" fill="#303f40" opacity=".3" transform="translate(4,4)"/>
  <path d="M10 344h77v119H10Z" fill="url(#roof)" stroke="#435653" stroke-width="3"/>
  <path d="M49 345v117" stroke="#87928a" stroke-width="3"/>
  <g fill="#b3a589" stroke="#857b69"><rect x="39" y="323" width="9" height="6" rx="2"/><rect x="56" y="323" width="9" height="6" rx="2"/><circle cx="52" cy="324" r="9" fill="#e6dfc8"/></g>
  <g fill="#657253"><path d="M514 269q-46 22-55 72t-44 65q-23 11-38 56h137Z"/></g>
  <use href="#tree" transform="translate(44 58) scale(1.2)"/><use href="#tree" transform="translate(92 32) scale(.78)"/>
  <use href="#tree" transform="translate(465 35)"/><use href="#tree" transform="translate(486 320) scale(.85)"/>
  <use href="#tree" transform="translate(475 395) scale(1.3)"/><use href="#tree" transform="translate(422 441)"/>
  <use href="#plant" x="296" y="31"/><use href="#plant" x="320" y="35"/><use href="#plant" x="344" y="36"/>
  <use href="#plant" x="503" y="357"/><use href="#plant" x="453" y="448"/>
</svg>`;

export const exampleGardenImage = "data:image/svg+xml," + encodeURIComponent(garden);
