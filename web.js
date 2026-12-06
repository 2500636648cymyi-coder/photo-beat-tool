'use strict';

(function () {
  const maxBytes = 24 * 1024 * 1024;
  const samplesByTrack = new Map([
    ['apple:1843145543', 'sampleUnderground'],
    ['apple:200942406', 'sampleSelector'],
    ['spotify:1H3LJGomdWpvtVvxN372Lp', 'sampleSangLien'],
    ['spotify:59gAXwLxVtS8ebM81GnpXp', 'sampleSelector']
  ]);

  function resolveLink(text) {
    const link = text.match(/https?:\/\/[^\s<>"'，。？！、）】]+/i);
    if (!link) throw new Error('请粘贴完整的 HTTPS 歌曲链接或音频直链。');
    let url;
    try { url = new URL(link[0]); }
    catch (error) { throw new Error('这个链接格式有误，请重新复制。'); }
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('请输入可直接访问的 HTTPS 链接。');
    }

    const host = url.hostname;
    const path = url.pathname;
    let provider;
    let song;
    if (host === 'music.apple.com') {
      provider = 'apple';
      const track = path.match(/\/song\/(?:[^/]+\/)?(\d+)\/?$/);
      song = url.searchParams.get('i') || (track && track[1]);
    } else if (host === 'open.spotify.com') {
      provider = 'spotify';
      const track = path.match(/\/track\/([a-zA-Z0-9]+)\/?$/);
      song = track && track[1];
    } else if (host === '163cn.tv' || /(?:^|\.)music\.163\.com$/.test(host)) {
      provider = '网易云音乐';
    } else if (/^(?:[a-z0-9-]+\.)?y\.qq\.com$/.test(host)) {
      provider = 'QQ 音乐';
    } else if (host === 'spotify.link') {
      provider = 'Spotify';
    }
    if (!provider) return { url };

    const sample = samplesByTrack.get(provider + ':' + song);
    if (sample) return { sample };
    throw new Error('这首歌的分享链接尚未收录。可以选择本地音频文件，或粘贴可跨域读取的音频直链。');
  }

  async function directAudio(url) {
    const abort = typeof AbortController === 'function' ? new AbortController() : null;
    const timeout = abort ? setTimeout(() => abort.abort(), 15000) : null;
    try {
      const options = { credentials: 'omit', referrerPolicy: 'no-referrer' };
      if (abort) options.signal = abort.signal;
      const response = await fetch(url.href, options);
      if (!response.ok) throw new Error('response');
      if (/^text\//i.test(response.headers.get('Content-Type') || '')) {
        throw new Error('page');
      }
      if (Number(response.headers.get('Content-Length')) > maxBytes) throw new Error('size');
      if (!response.body || typeof response.body.getReader !== 'function') {
        return await window.beatMusic.arrayFromBlob(await response.blob());
      }
      const reader = response.body.getReader();
      const chunks = [];
      let bytes = 0;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > maxBytes) {
          await reader.cancel();
          throw new Error('size');
        }
        chunks.push(chunk.value);
      }
      return await window.beatMusic.arrayFromBlob(new Blob(chunks));
    } catch (error) {
      if (error.message === 'size') throw new Error('音乐文件超过 24 MB，请选较短的片段。');
      if (error.message === 'page') throw new Error('这是播放页面，请粘贴音频直链或选择本地音乐文件。');
      throw new Error('链接无法直接读取。请使用允许跨域访问的音频直链，或选择本地文件。');
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  function saveVideo(url, extension) {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'beatcut-' + Date.now() + '.' + extension;
    document.body.append(link);
    link.click();
    link.remove();
  }

  window.beatWeb = {
    resolveLink, directAudio, saveVideo,
    photoCredit: series => 'https://tunbjork.se/' + series.toLowerCase()
  };
})();
