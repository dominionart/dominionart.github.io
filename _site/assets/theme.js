const brandLogo = document.querySelector('.brand-logo');
if (brandLogo) {
  const showBrandLogo = () => {
    if (!brandLogo.naturalWidth) return;
    brandLogo.hidden = false;
    brandLogo.previousElementSibling.hidden = true;
  };
  brandLogo.addEventListener('load', showBrandLogo);
  if (brandLogo.complete) showBrandLogo();
}

const languageMenu = document.querySelector('.language-menu');
languageMenu.addEventListener('click', event => {
  const link = event.target.closest('[data-language]');
  if (!link) return;
  try { localStorage.setItem('afterlight-language', link.dataset.language); } catch {}
  link.hash = location.hash;
});
document.addEventListener('click', event => {
  if (!languageMenu.contains(event.target)) languageMenu.open = false;
});
languageMenu.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    languageMenu.open = false;
    languageMenu.querySelector('summary').focus();
  }
});

const appearanceToggle = document.querySelector('.appearance-toggle');
const root = document.documentElement;
appearanceToggle.setAttribute('aria-pressed', root.dataset.appearance === 'light');
appearanceToggle.hidden = false;
appearanceToggle.addEventListener('click', () => {
  const light = root.dataset.appearance !== 'light';
  root.dataset.appearance = light ? 'light' : 'dark';
  appearanceToggle.setAttribute('aria-pressed', light);
  try {
    localStorage.setItem('afterlight-appearance', root.dataset.appearance);
  } catch {
    // The current page can still switch when browser storage is unavailable.
  }
});

const viewer = document.querySelector('.viewer');
const stage = viewer.querySelector('.viewer-stage');
const grid = viewer.querySelector('.viewer-grid');
const details = viewer.querySelector('.viewer-details');
const image = viewer.querySelector('.viewer-image');
const video = viewer.querySelector('.viewer-video');
const videoStatus = viewer.querySelector('.viewer-video-status');
const title = viewer.querySelector('#viewer-title');
const caption = viewer.querySelector('.viewer-caption');
const position = viewer.querySelector('.viewer-position');
const previous = viewer.querySelector('.previous');
const next = viewer.querySelector('.next');
const close = viewer.querySelector('.close-viewer');

let slides = [];
let index = 0;
let trigger;
let touchStart;
const mobileViewer = matchMedia('(hover: none) and (pointer: coarse)');

let photoExpanded = false;
let videoPlaying = false;

function renderedMediaWidth(media, width, height) {
  const bounds = media.getBoundingClientRect();
  return Math.min(bounds.width, bounds.height * width / height);
}

function updateMediaLayout() {
  viewer.classList.remove('media-expanded');
  if (!viewer.open || !grid.hidden || !mobileViewer.matches) return;
  const isPhoto = !image.hidden;
  if (isPhoto ? !photoExpanded || !image.complete : !videoPlaying) return;

  const media = isPhoto ? image : video;
  const width = isPhoto ? image.naturalWidth : video.videoWidth;
  const height = isPhoto ? image.naturalHeight : video.videoHeight;
  if (!width || !height) return;

  // Measure both layouts synchronously so the trial layout never paints.
  const normalWidth = renderedMediaWidth(media, width, height);
  viewer.classList.add('media-expanded');
  const expandedWidth = renderedMediaWidth(media, width, height);
  if (expandedWidth <= normalWidth + 0.5) viewer.classList.remove('media-expanded');
}

function photoOffset(clientX, clientY) {
  if (image.hidden || !image.naturalWidth) return null;
  // Object-fit can leave empty space around the photo.
  const bounds = image.getBoundingClientRect();
  const scale = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
  const x = clientX - (bounds.left + bounds.width / 2);
  const y = clientY - (bounds.top + bounds.height / 2);
  if (Math.abs(x) > image.naturalWidth * scale / 2 ||
      Math.abs(y) > image.naturalHeight * scale / 2) return null;
  return x;
}

function stopVideo() {
  videoPlaying = false;
  viewer.classList.remove('media-expanded');
  videoStatus.hidden = true;
  video.controls = false;
  if (!video.hasAttribute('src')) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

function showSlide() {
  image.classList.remove('reveal');
  image.onload = null;
  const slide = slides[index];
  const isVideo = slide.type === 'video';
  stopVideo();
  image.hidden = isVideo;
  video.hidden = !isVideo;
  if (isVideo) {
    video.poster = slide.poster || '';
    video.setAttribute('aria-label', slide.alt || viewer.dataset.video);
    videoStatus.textContent = viewer.dataset.loading;
    videoStatus.classList.add('is-loading');
    videoStatus.hidden = false;
    video.src = slide.src;
    // Request playback during the gesture so it can start once data arrives.
    video.play().catch(error => {
      if (error.name === 'NotAllowedError' && viewer.open && !video.hidden) {
        video.controls = true;
        videoStatus.hidden = true;
      }
    });
  } else {
    image.alt = slide.alt;
    image.src = slide.src;
  }
  caption.textContent = slide.caption || slide.alt;
  position.textContent = slides.length > 1 ? `${index + 1} / ${slides.length}` : '';
  previous.hidden = next.hidden = slides.length < 2;
  updateMediaLayout();
}

function openSlide(selected) {
  index = selected;
  grid.hidden = true;
  stage.hidden = details.hidden = false;
  showSlide();
  if (!image.hidden) {
    // Animate the opening photo once it is ready, including cached images.
    const reveal = () => image.classList.add('reveal');
    if (image.complete && image.naturalWidth) reveal();
    else image.onload = reveal;
  }
}

function showGrid() {
  stage.hidden = details.hidden = true;
  grid.hidden = false;
  grid.style.setProperty('--items', slides.length);
  grid.replaceChildren();
  slides.forEach((slide, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    const isVideo = slide.type === 'video';
    const label = isVideo ? viewer.dataset.video : viewer.dataset.photo;
    button.setAttribute('aria-label', label + ' ' + (i + 1) + ' / ' + slides.length + ' · ' + slide.alt);
    const src = isVideo ? slide.poster : slide.src;
    if (src) {
      const thumbnail = document.createElement('img');
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      thumbnail.src = src;
      button.append(thumbnail);
    }
    if (isVideo) {
      const mark = document.createElement('span');
      mark.className = 'play-mark';
      mark.textContent = '▶';
      button.append(mark);
    }
    button.addEventListener('click', () => {
      openSlide(i);
      close.focus({ preventScroll: true });
    });
    grid.append(button);
  });
  grid.scrollTop = 0;
}

function openViewer(items, heading, opener) {
  photoExpanded = mobileViewer.matches;
  slides = items;
  trigger = opener;
  title.textContent = heading;
  const useGrid = opener.hasAttribute('data-grid') && items.length > 1;
  if (useGrid) showGrid();
  viewer.showModal();
  if (!useGrid) openSlide(0);
  document.documentElement.classList.add('viewer-open');
}

function moveSlide(direction) {
  if (slides.length > 1) {
    index = (index + direction + slides.length) % slides.length;
    showSlide();
  }
}

if (typeof viewer.showModal === 'function') {
  document.querySelectorAll('[data-gallery]').forEach(link => {
    const slides = link.closest('.card').querySelector('template').content;
    const items = Array.from(slides.children, slide => slide.dataset);
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      openViewer(items, link.querySelector('h3').textContent, link);
    });
  });

  document.querySelectorAll('[data-article-images] img').forEach(photo => {
    const existingLink = photo.closest('a');
    const opener = existingLink || document.createElement('button');
    if (!existingLink) {
      opener.type = 'button';
      opener.className = 'inline-photo';
      photo.replaceWith(opener);
      opener.append(photo);
    }
    const description = photo.closest('figure')?.querySelector('figcaption')?.textContent.trim();
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-label', photo.alt ? `${viewer.dataset.photo}: ${photo.alt}` : viewer.dataset.photo);
    opener.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      openViewer([{
        src: photo.currentSrc || photo.src,
        alt: photo.alt,
        caption: description || photo.title
      }], document.querySelector('.entry h1').textContent, opener);
    });
  });

  let closing = false;
  function closeViewer() {
    if (closing) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !viewer.animate) {
      viewer.close();
      return;
    }
    closing = true;
    const fade = viewer.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 120, easing: 'ease-in'
    });
    const finishClose = () => {
      viewer.close();
      closing = false;
    };
    fade.finished.then(finishClose, finishClose);
  }
  close.addEventListener('click', closeViewer);
  viewer.addEventListener('cancel', event => {
    event.preventDefault();
    closeViewer();
  });
  previous.addEventListener('click', () => moveSlide(-1));
  next.addEventListener('click', () => moveSlide(1));
  video.addEventListener('playing', () => {
    if (viewer.open && !video.hidden && !video.paused && !video.ended &&
        video.readyState >= video.HAVE_FUTURE_DATA) {
      videoPlaying = true;
      updateMediaLayout();
    }
  });
  for (const event of ['loadstart', 'waiting', 'pause', 'ended', 'emptied', 'error']) {
    video.addEventListener(event, () => {
      videoPlaying = false;
      if (!video.hidden) updateMediaLayout();
    });
  }
  video.addEventListener('canplay', () => {
    if (video.readyState < video.HAVE_FUTURE_DATA) return;
    video.controls = true;
    videoStatus.hidden = true;
  });
  video.addEventListener('error', () => {
    if (!video.error) return;
    videoStatus.classList.remove('is-loading');
    videoStatus.textContent = viewer.dataset.error;
    videoStatus.hidden = false;
  });
  image.addEventListener('load', updateMediaLayout);
  video.addEventListener('resize', updateMediaLayout);
  window.addEventListener('resize', updateMediaLayout);
  mobileViewer.addEventListener('change', updateMediaLayout);
  image.addEventListener('click', event => {
    if (slides.length < 2 || event.pointerType === 'touch') return;
    const x = photoOffset(event.clientX, event.clientY);
    if (x !== null) moveSlide(x < 0 ? -1 : 1);
  });

  viewer.addEventListener('close', () => {
    image.onload = null;
    image.removeAttribute('src');
    stopVideo();
    grid.hidden = true;
    grid.replaceChildren();
    photoExpanded = false;
    document.documentElement.classList.remove('viewer-open');
    touchStart = undefined;
    trigger?.focus({ preventScroll: true });
  });
  viewer.addEventListener('keydown', event => {
    if (grid.hidden && event.target !== video && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      moveSlide(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && event.isPrimary && !event.target.closest('button, video')) {
      touchStart = {
        x: event.clientX,
        y: event.clientY,
        onPhoto: event.target === image && photoOffset(event.clientX, event.clientY) !== null
      };
      stage.setPointerCapture(event.pointerId);
    }
  });
  stage.addEventListener('pointerup', event => {
    if (!touchStart || !event.isPrimary) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      moveSlide(dx > 0 ? -1 : 1);
    } else if (mobileViewer.matches && touchStart.onPhoto && Math.hypot(dx, dy) < 10) {
      photoExpanded = !viewer.classList.contains('media-expanded');
      updateMediaLayout();
      photoExpanded = viewer.classList.contains('media-expanded');
    }
    touchStart = undefined;
  });
  stage.addEventListener('pointercancel', () => { touchStart = undefined; });
}

const filters = document.querySelector('.filters');
if (filters) {
  const buttons = filters.querySelectorAll('button');
  const cards = document.querySelectorAll('.card');
  const empty = document.querySelector('[data-empty]');
  filters.hidden = false;
  filters.addEventListener('click', event => {
    const selected = event.target.closest('button');
    if (!selected) return;
    buttons.forEach(button => button.setAttribute('aria-pressed', button === selected));
    let visible = 0;
    cards.forEach(card => {
      card.hidden = selected.dataset.filter !== 'all' && card.dataset.kind !== selected.dataset.filter;
      if (!card.hidden) visible += 1;
    });
    empty.hidden = visible > 0;
  });
}
