/*!
 * 给正文图片补上原生懒加载 / 异步解码
 * - 跳过首屏 Banner（class 含 object-cover）和已经有 loading 属性的图片
 * - 不改变图片地址，只加属性，兼容 Swup 单页切换
 */
'use strict';

const IMG_TAG = /<img\b[^>]*>/gi;

hexo.extend.filter.register('after_render:html', function (str) {
  return str.replace(IMG_TAG, function (tag) {
    // 首屏横幅（亮/暗两张）不懒加载，避免 LCP 变慢
    if (/object-cover/.test(tag) || /home-banner/i.test(tag)) return tag;
    // 全局背景图（blur）属于首屏视觉，不懒加载
    if (/filter:\s*blur/.test(tag)) return tag;
    if (/\bloading\s*=/.test(tag)) return tag;

    return tag.replace(/<img\b/i, '<img loading="lazy" decoding="async"');
  });
});
