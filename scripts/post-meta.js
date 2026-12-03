/*!
 * 为没有写 description 的文章自动生成摘要
 * - 取正文第一段（hexo 的 excerpt），去掉 HTML / 实体 / 多余空白
 * - 结果写入 page.description，供 <meta name="description">、og:description 使用
 */
'use strict';

const MAX_LEN = 110;

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');
}

function toPlainText(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*`_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

hexo.extend.filter.register(
  'after_post_render',
  function (data) {
    if (!data || data.layout === 'page') return data;
    if (data.description && String(data.description).trim()) return data;

    const text = toPlainText(data.excerpt || data.content);
    if (text) {
      data.description = text.length > MAX_LEN ? text.slice(0, MAX_LEN) + '…' : text;
    }

    return data;
  },
  1
);
