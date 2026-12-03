/*!
 * 正文图片增强：
 * 1) 补原生懒加载（loading="lazy" decoding="async"）
 * 2) 补 width/height，让浏览器提前占位，消除图片加载时的布局抖动（CLS）
 *    - 主题开了 lazyload 时真实地址在 data-src，这里以 data-src 为准
 * 只做属性增强，不改图片地址，兼容 Swup 单页切换。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const IMG_TAG = /<img\b[^>]*>/gi;
const sizeCache = new Map();

function readSize(file) {
  if (sizeCache.has(file)) return sizeCache.get(file);
  let size = null;
  try {
    const buf = fs.readFileSync(file);
    size = parseSize(buf);
  } catch (e) {
    size = null;
  }
  sizeCache.set(file, size);
  return size;
}

function parseSize(buf) {
  // PNG
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  // GIF
  if (buf.length > 10 && buf.slice(0, 3).toString('ascii') === 'GIF') {
    return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
  }
  // WebP
  if (buf.length > 30 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') {
    const type = buf.slice(12, 16).toString('ascii');
    if (type === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (type === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
    }
    if (type === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  }
  // JPEG
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(i + 2);
      const isSOF = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSOF) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

// 站点 URL → 本地源文件
function resolveFile(url) {
  let p;
  try {
    p = decodeURIComponent(url.split('#')[0].split('?')[0]);
  } catch (e) {
    p = url;
  }
  if (!p || p.startsWith('http') || p.startsWith('//') || p.startsWith('data:')) return null;
  const rel = p.replace(/^\/+/, '');

  const candidates = [
    path.join(hexo.source_dir, rel),
    path.join(hexo.theme_dir, 'source', rel),
    path.join(hexo.base_dir, rel)
  ];

  // 文章资源：/2025/12/21/Macmini4/photo.jpg → source/_posts/Macmini4/photo.jpg
  const m = rel.match(/^\d{4}\/\d{2}\/\d{2}\/([^/]+)\/(.+)$/);
  if (m) candidates.push(path.join(hexo.source_dir, '_posts', m[1], m[2]));

  for (const f of candidates) {
    try {
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
    } catch (e) { /* ignore */ }
  }
  return null;
}

function pickSrc(tag) {
  const dataSrc = tag.match(/\bdata-src\s*=\s*["']([^"']+)["']/i);
  if (dataSrc) return dataSrc[1];
  const src = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
  return src ? src[1] : null;
}

hexo.extend.filter.register('after_render:html', function (str) {
  function enhance(segment) {
    return segment.replace(IMG_TAG, function (tag) {
      // 首屏横幅不懒加载
      const isBanner = /object-cover/.test(tag) || /home-banner/i.test(tag);

      if (!isBanner && !/\bloading\s*=/.test(tag)) {
        tag = tag.replace(/<img\b/i, '<img loading="lazy" decoding="async"');
      }

      if (/\bwidth\s*=|\bheight\s*=/.test(tag)) return tag;

      const src = pickSrc(tag);
      if (!src) return tag;
      const file = resolveFile(src);
      if (!file) return tag;
      const size = readSize(file);
      if (!size || !size.w || !size.h) return tag;

      return tag.replace(/<img\b/i, `<img width="${size.w}" height="${size.h}"`);
    });
  }

  // 全局背景块（fixed 全屏）先摘出来，不参与懒加载/占位处理
  const parked = [];
  const masked = str.replace(/<div class="global-body-bg"[\s\S]*?<\/div>/, function (block) {
    parked.push(block);
    return `<!--__GB${parked.length - 1}__-->`;
  });

  return enhance(masked).replace(/<!--__GB(\d+)__-->/g, function (m, i) {
    return parked[Number(i)];
  });
});
