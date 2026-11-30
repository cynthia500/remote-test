(() => {
  const panelSelector = ".login-page .login-hero";

  function moveSpot(event) {
    if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
    const panel = event.target.closest(panelSelector);
    if (!panel) return;

    let spot = panel.querySelector(".login-night-spot");
    if (!spot && event.type !== "click") return;
    if (!spot) {
      spot = document.createElement("span");
      spot.className = "login-night-spot";
      spot.setAttribute("aria-hidden", "true");
      panel.append(spot);
    }

    const bounds = panel.getBoundingClientRect();
    spot.style.left = (event.clientX - bounds.left) + "px";
    spot.style.top = (event.clientY - bounds.top) + "px";
    const radius = spot.offsetWidth * .29;
    for (const text of panel.querySelectorAll(".hero-copy :is(.eyebrow, h1, p)")) {
      const rect = text.getBoundingClientRect();
      text.style.setProperty("--night-x", (event.clientX - rect.left) + "px");
      text.style.setProperty("--night-y", (event.clientY - rect.top) + "px");
      text.style.setProperty("--night-radius", radius + "px");
    }
    const cards = panel.querySelectorAll(".hero-features li");
    let selectedCard = event.target.closest(".hero-features li");
    if (!selectedCard) {
      let nearestDistance = radius;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const dx = Math.max(rect.left - event.clientX, event.clientX - rect.right, 0);
        const dy = Math.max(rect.top - event.clientY, event.clientY - rect.bottom, 0);
        const distance = Math.hypot(dx, dy);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          selectedCard = card;
        }
      }
    }
    for (const card of cards) {
      card.classList.toggle("login-night-spot-overlap", card === selectedCard);
    }
    panel.classList.add("login-night-spot-active");
  }

  document.addEventListener("click", moveSpot);
  document.addEventListener("pointermove", moveSpot, { passive: true });

  document.addEventListener("pointerout", event => {
    if (!(event.target instanceof Element)) return;
    const panel = event.target.closest(panelSelector);
    if (!panel || (event.relatedTarget instanceof Node && panel.contains(event.relatedTarget))) return;
    panel.classList.remove("login-night-spot-active");
    panel.querySelector(".login-night-spot")?.remove();
    for (const card of panel.querySelectorAll(".login-night-spot-overlap")) {
      card.classList.remove("login-night-spot-overlap");
    }
  });
})();
