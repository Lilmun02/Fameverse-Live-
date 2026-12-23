export function advanceGiftPlayback(queue, id) {
  return id && queue[0]?.id === id ? queue.slice(1) : queue;
}

// Ended/error normally release the matching receipt. Only lack of forward
// progress triggers the video watchdog, so healthy animations aren't cropped.
export function watchGiftPlayback(video, expire) {
  const timeout = video ? 15000 : 2000;
  let lastTime = video?.currentTime ?? 0;
  let timer = setTimeout(expire, timeout);
  function progress() {
    if (video.currentTime <= lastTime) return;
    lastTime = video.currentTime;
    clearTimeout(timer);
    timer = setTimeout(expire, timeout);
  }
  video?.addEventListener('timeupdate', progress);
  return () => {
    clearTimeout(timer);
    video?.removeEventListener('timeupdate', progress);
  };
}
