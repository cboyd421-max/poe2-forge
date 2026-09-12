'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parse}=require('node-html-parser');
const {extractOfficialPatch}=require('../tools/forum-patch.cjs');
const html='<h1>0.5.5 Test Hotfix</h1><div class="content">Navigation</div><table class="forumPostListTable"><tr class="staff"><td class="content-container"><div class="content"><h3>0.5.5 Test Hotfix</h3><ul><li>Updated a skill&#039;s damage &amp; mana.</li><li>Fixed a crash.</li></ul><script>Unsafe script text</script></div><div class="signature">Staff signature</div></td><td><div class="roleLabel">Grinding Gear Games</div><div class="post_anchor" id="p123"></div><span class="post_date">Observed date</span></td></tr><tr><td class="content-container"><div class="content">Community reply claiming a fabricated nerf.</div></td></tr></table>';
test('Official capture selects the first staff body, decodes text and excludes replies and signatures',()=>{
  const result=extractOfficialPatch(html,parse,'0.5.5 Test Hotfix');
  assert.ok(result.text.includes("skill's damage & mana"));assert.ok(result.text.includes('\nFixed a crash.'));
  for(const excluded of ['Navigation','Staff signature','fabricated nerf','Unsafe script'])assert.ok(!result.text.includes(excluded));
  assert.equal(result.postId,'p123');assert.equal(result.postedAt,'Observed date');
});
test('Missing staff identification, wrong source title and missing first post fail without indexing replies',()=>{
  assert.throws(()=>extractOfficialPatch(html.replace('class="staff"','class="user"'),parse,'0.5.5 Test Hotfix'),/staff/);
  assert.throws(()=>extractOfficialPatch(html.replace('Grinding Gear Games','Community Member'),parse,'0.5.5 Test Hotfix'),/staff/);
  assert.throws(()=>extractOfficialPatch(html,parse,'0.5.5 Different Hotfix'),/title/);
  assert.throws(()=>extractOfficialPatch('<h1>0.5.5 Test Hotfix</h1>',parse,'0.5.5 Test Hotfix'),/staff/);
});
test('The official news-post layout retains appended updates and binds the adjoining staff metadata',()=>{
  const news='<title>Early Access Patch Notes - 0.5.5 Patch Notes - Forum - Path of Exile</title><table class="forumPostListTable"><tr class="newsPost"><td><div class="content"><h2>Content update</h2><p>Original official patch changes.</p><div class="spoilerContent">Appended correction to the patch notes.</div></div></td></tr><tr class="newsPost newsPostInfo"><td><span class="profile-link staff">Author</span><div class="roleLabel">Grinding Gear Games</div><a class="posted-by-link" href="#p456">Posted by</a></td></tr><tr><td class="content-container"><div class="content">An unrelated reply.</div></td></tr></table>';
  const result=extractOfficialPatch(news,parse,'0.5.5 Patch Notes');assert.ok(result.text.includes('Appended correction'));assert.ok(!result.text.includes('unrelated reply'));assert.equal(result.postId,'p456');
  assert.throws(()=>extractOfficialPatch(news.replace('profile-link staff','profile-link'),parse,'0.5.5 Patch Notes'),/staff/);
});
