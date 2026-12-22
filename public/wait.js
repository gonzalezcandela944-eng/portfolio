// holds the hero until the 3D stage is ready, 5 seconds at most
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('wait')
  setTimeout(() => document.documentElement.classList.remove('wait'), 5000)
}
