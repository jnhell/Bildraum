const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const css=fs.readFileSync('bildraum.css','utf8');
const home=fs.readFileSync('home-staging/responsive-home.css','utf8');
const filmCSS=fs.readFileSync('film/film.css','utf8');
const filmJS=fs.readFileSync('film/film.js','utf8');
test('the home library and settings share a right-side width at the same breakpoint',()=>{
 assert.match(home,/@media\(min-width:768px\)/);
 assert.match(home,/grid-template-columns:minmax\(0,1fr\) var\(--side-panel-width\)/);
 assert.match(home,/#homeLower\{[\s\S]*?grid-column:2;grid-row:1/);
 assert.match(css,/#filterPanel\{width:min\(var\(--side-panel-width\),100%\)/);
 assert.match(home,/#homeLower #recentList[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
});
test('both filter rails have compact buttons and right-aligned reset and sort in either film state',()=>{
 assert.match(html,/bar.insertBefore\(button,bar.querySelector\('\[data-grid-filter="sort"\]'\)\)/);
 assert.match(css,/#gridFilterRail \.grid-filter-reset,#gridToolsRow \.grid-filter-reset\{margin-inline-start:auto\}/);
 assert.match(filmCSS,/\.film-disabled \.grid-filter-icon\{flex:0 1 44px/);
 assert.match(filmJS,/for\(const b of \[\.\.\.choices.children\]\)bar.insertBefore\(b,reset\)/);
});
test('detail toolbar keeps editing, pro mode and stacks together; playback and fill are separate',()=>{
 const left=html.match(/<div class="rating-tools">([\s\S]*?)<\/div>/)[1];
 const right=html.match(/<div class="overlay-actions">([\s\S]*?)<\/div>/)[1];
 const ids=str=>[...str.matchAll(/<button[^>]+id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids(left),['tagToggle','proModeToggle','stackDetailToggle']);
 assert.deepEqual(ids(right),['slidePlay','detailFill']);
 assert.doesNotMatch(html,/id="star(?:Toggle|Count)"/);
 assert.match(html,/<dialog id="albumRatingDialog"[^>]*><div class="rating-sub" id="starSub"/);
 assert.match(html,/createStarButtons\(\$\('tagWorkStars'\)/);
});
