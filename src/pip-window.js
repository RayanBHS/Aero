(() => {
  const video = document.getElementById('pip-video');
  const titleEl = document.getElementById('pip-title');
  const playBtn = document.getElementById('pip-play');
  const iconPlay = document.getElementById('pip-icon-play');
  const iconPause = document.getElementById('pip-icon-pause');
  const muteBtn = document.getElementById('pip-mute');
  const iconVolOn = document.getElementById('pip-icon-vol-on');
  const iconVolOff = document.getElementById('pip-icon-vol-off');

  let currentStream = null;
  let attachSeq = 0;

  function stopStream() {
    if (currentStream) {
      for (const track of currentStream.getTracks()) {
        try { track.stop(); } catch {}
      }
      currentStream = null;
    }
    if (video && video.srcObject) {
      video.srcObject = null;
    }
  }

  function applyMeta(meta) {
    if (!meta || typeof meta !== 'object') return;
    if (typeof meta.title === 'string' && titleEl) {
      const next = meta.title.trim() || 'Picture-in-Picture';
      titleEl.textContent = next;
      document.title = next;
    }
    if (typeof meta.playing === 'boolean' && playBtn && iconPlay && iconPause) {
      iconPlay.classList.toggle('icon-hidden', meta.playing);
      iconPause.classList.toggle('icon-hidden', !meta.playing);
      playBtn.title = meta.playing ? 'Pause' : 'Lecture';
    }
    if (typeof meta.muted === 'boolean' && muteBtn && iconVolOn && iconVolOff) {
      muteBtn.classList.toggle('muted', meta.muted);
      iconVolOn.classList.toggle('icon-hidden', meta.muted);
      iconVolOff.classList.toggle('icon-hidden', !meta.muted);
      muteBtn.title = meta.muted ? 'Activer le son' : 'Couper le son';
    }
  }

  async function startCapture() {
    const seq = ++attachSeq;
    stopStream();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 60, max: 60 } },
        audio: false
      });
      if (seq !== attachSeq) {
        for (const track of stream.getTracks()) {
          try { track.stop(); } catch {}
        }
        return;
      }
      currentStream = stream;
      video.srcObject = stream;
      video.play().catch(() => {});
    } catch {
      // Guest may have closed while negotiating capture
    }
  }

  document.getElementById('pip-return')?.addEventListener('click', e => {
    e.stopPropagation();
    window.pipApi.action('return');
  });
  document.getElementById('pip-close')?.addEventListener('click', e => {
    e.stopPropagation();
    window.pipApi.action('close');
  });
  playBtn?.addEventListener('click', e => {
    e.stopPropagation();
    window.pipApi.action('toggle-play');
  });
  document.getElementById('pip-prev')?.addEventListener('click', e => {
    e.stopPropagation();
    window.pipApi.action('prev');
  });
  document.getElementById('pip-next')?.addEventListener('click', e => {
    e.stopPropagation();
    window.pipApi.action('next');
  });
  muteBtn?.addEventListener('click', e => {
    e.stopPropagation();
    window.pipApi.action('mute');
  });

  window.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      window.pipApi.action('toggle-play');
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      window.pipApi.action('mute');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      window.pipApi.action('close');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      window.pipApi.action('prev');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      window.pipApi.action('next');
    }
  });

  window.addEventListener('beforeunload', stopStream);

  if (window.pipApi) {
    window.pipApi.onAttach(payload => {
      applyMeta(payload);
      startCapture();
    });
    window.pipApi.onMeta(meta => {
      applyMeta(meta);
    });
  }
})();
