// Generate a standalone single-model repo (e.g. codesstar/awesome-gpt-6.3) from this repo's data.
// Usage: node scripts/build-single.mjs <model-id> <output dir>   (the output dir is a clone of the single-model repo)
import { writeFile, mkdir, copyFile, rm, readdir } from 'node:fs/promises'
import path from 'node:path'
import { ROOT, CATEGORIES, STRINGS, loadCatalog, loadWorks, byLikes, beijingToday, grid } from './lib.mjs'

const [modelId, outDir] = process.argv.slice(2)
if (!modelId || !outDir) throw new Error('Usage: node scripts/build-single.mjs <model-id> <output dir>')

const today = process.env.BUILD_DATE || beijingToday()
const { site, findModel } = await loadCatalog()
const { vendor, model } = findModel(modelId)
if (!model.repo) throw new Error(`${modelId} has no "repo" in data/models.json`)

// Previews move from assets/gifs/<model>/NNN.ext to assets/gifs/NNN.ext in the single repo.
const works = (await loadWorks(vendor, model))
  .map(w => ({ ...w, model, vendor, preview: w.preview && !/^https?:/.test(w.preview) ? `assets/gifs/${path.basename(w.preview)}` : w.preview }))
  .sort(byLikes)

const TEXT = {
  en: {
    title: `Made with ${model.name}`,
    tagline: `Things built with ${model.name} that you can open or watch, each with a preview and creator credit.`,
    intro: n => `${n} works, sorted by likes within each section. Collected from X and checked by hand; updated as new ones show up.`,
    sections: 'Sections',
    more: `More models (Claude, GPT, Gemini and more) live in [${site.repo}](https://github.com/${site.repo}).`,
  },
  zh: {
    title: `Made with ${model.name}`,
    tagline: `用 ${model.name} 做出来、能直接打开或观看的作品，每个都附预览和作者署名。`,
    intro: n => `共收录 ${n} 个作品，每个分类内按点赞排序。素材来自 X，逐条人工核实，有新作品就更新。`,
    sections: '分类',
    more: `其他模型（Claude、GPT、Gemini 等）的作品见总仓库 [${site.repo}](https://github.com/${site.repo})。`,
  },
}

const readmeName = lang => (lang === 'zh' ? 'README.zh-CN.md' : 'README.md')
const badge = (label, value, color) => `![${label}](https://img.shields.io/badge/${encodeURIComponent(label)}-${encodeURIComponent(String(value).replace(/-/g, '--'))}-${color})`

function readme(lang) {
  const s = STRINGS[lang]
  const t = TEXT[lang]
  const groups = CATEGORIES.map(c => [c, works.filter(w => w.category === c)]).filter(([, list]) => list.length)
  const out = []
  out.push('<div align="center">', '', `<h1>${t.title}</h1>`, '', `<h3>${t.tagline}</h3>`, '')
  out.push([
    '[![Awesome](https://awesome.re/badge.svg)](https://awesome.re)',
    badge(s.works, works.length, '6b4eff'),
    badge(lang === 'zh' ? '更新' : 'updated', today, '2ea44f'),
    '[![License: CC0-1.0](https://img.shields.io/badge/License-CC0_1.0-lightgrey.svg)](LICENSE)',
  ].join('\n'), '')
  out.push(lang === 'zh' ? '[English](README.md) · **简体中文**' : '**English** · [简体中文](README.zh-CN.md)', '')
  out.push('</div>', '')
  if (model.status === 'unofficial') out.push(`> ${s.unofficialNote(model.name)}`, '')
  else if (model.released) out.push(lang === 'zh' ? `> ${model.name} 于 ${model.released} 发布。` : `> ${model.name} was released on ${model.released}.`, '')
  out.push(t.intro(works.length), '', t.more, '')
  out.push(`**${t.sections}：** ` + groups.map(([c, list]) => `[${s.categories[c]}](#${c}) ${list.length}`).join(' · '), '')
  for (const [c, list] of groups) out.push(`<a id="${c}"></a>`, '', `## ${s.categories[c]}`, '', grid(list, lang, ''), '')
  out.push('---', '', `## 🤝 ${s.contribute}`, '', s.contributeBody, '')
  out.push(`## ${s.disclaimer}`, '', s.disclaimerBody, '')
  out.push(`## ${s.license}`, '', s.licenseBody, '', s.maintained(site.maintainer, site.maintainer_url), '')
  return out.join('\n')
}

await mkdir(path.join(outDir, 'data'), { recursive: true })
await rm(path.join(outDir, 'assets/gifs'), { recursive: true, force: true })
await mkdir(path.join(outDir, 'assets/gifs'), { recursive: true })
for (const w of works) {
  if (w.preview && !/^https?:/.test(w.preview)) await copyFile(path.join(ROOT, 'assets/gifs', model.id, path.basename(w.preview)), path.join(outDir, w.preview))
}
const plain = works.map(({ model: _m, vendor: _v, ...w }) => w)
await writeFile(path.join(outDir, 'data/works.json'), JSON.stringify(plain, null, 1) + '\n')
for (const lang of ['en', 'zh']) await writeFile(path.join(outDir, readmeName(lang)), readme(lang))
await copyFile(path.join(ROOT, 'LICENSE'), path.join(outDir, 'LICENSE'))
// The single repo is generated, so contributions go through Issues; the data itself lives in the main repo.
await writeFile(path.join(outDir, 'CONTRIBUTING.md'), [
  '# Contributing', '',
  `Found a ${model.name} work that's missing? [Open an Issue](../../issues/new/choose) with the work link, the original post and the creator handle.`,
  'The work must open directly (or be a video demo) and the creator must say which model they used.', '',
  `This list is generated from [${site.repo}](https://github.com/${site.repo}), so please don't edit README.md or data/works.json by hand.`, '',
  '---', '',
  '# 投稿', '',
  `发现漏掉的 ${model.name} 作品？[开一个 Issue](../../issues/new/choose)，附上作品链接、原帖链接和作者账号。要求作品能直接打开（或是视频演示），且作者说明了用的是哪个模型。`, '',
  `本仓库由 [${site.repo}](https://github.com/${site.repo}) 自动生成，请不要手改 README.md 和 data/works.json。`, '',
].join('\n'))
await mkdir(path.join(outDir, '.github/ISSUE_TEMPLATE'), { recursive: true })
for (const file of await readdir(path.join(ROOT, '.github/ISSUE_TEMPLATE'))) {
  await copyFile(path.join(ROOT, '.github/ISSUE_TEMPLATE', file), path.join(outDir, '.github/ISSUE_TEMPLATE', file))
}
console.log(`${model.repo}: ${works.length} works -> ${outDir}`)
