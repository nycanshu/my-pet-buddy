// My Pet Buddy - Content Script
// Handles pet animations and webpage integration

(function() {
    'use strict';

    // Prevent multiple instances
    if (window.myPetBuddyLoaded) {
        return;
    }
    window.myPetBuddyLoaded = true;

    // Current popup theme — used to style the motivational bubble.
    // Mirrors the same fallback logic as popup.js: stored value wins,
    // otherwise honor the OS prefers-color-scheme.
    let currentTheme = 'light';
    function resolveTheme(stored) {
        if (stored === 'dark' || stored === 'light') return stored;
        return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    // Get pet selections and enabled status from storage
    chrome.storage.sync.get(['my-pet-selections', 'my-pet-enabled', 'my-pet-y-position', 'my-pet-speed', 'my-pet-selected-cat', 'my-pet-motion-mode', 'my-pet-theme'], function(result) {
        const selections = result['my-pet-selections'] || [];
        const isEnabled = result['my-pet-enabled'] || false;
        const yPosition = result['my-pet-y-position'] || 0;
        const speed = result['my-pet-speed'] || 10;
        const selectedCat = result['my-pet-selected-cat'] || 'cat-1';
        const motionMode = result['my-pet-motion-mode'] || 'parade';
        currentTheme = resolveTheme(result['my-pet-theme']);

        if (isEnabled && selections.length > 0) {
            createPetParade(selections, yPosition, speed, selectedCat, motionMode);
        }
    });

    // Stops whatever the current parade runs (rAF loops, start timers). Every
    // popup change re-renders, so without this each click would leave another
    // loop animating a detached pet, forever, in every open tab.
    let stopParade = () => {};

    function removePets() {
        stopParade();
        stopParade = () => {};
        if (motivationTimerId) {
            clearTimeout(motivationTimerId);
            motivationTimerId = null;
        }
        const existingContainer = document.getElementById('my-pet-container');
        if (existingContainer) {
            existingContainer.remove();
        }
    }

    // Create the pet parade container and pets
    function createPetParade(selections, yPosition, speed, selectedCat, motionMode) {
        removePets();

        // Someone who asked the OS to reduce motion gets a pet that stays put
        // at the left edge instead of one that walks across the page.
        if (motionMode === 'parade' && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            motionMode = 'left';
        }

        // Create main container
        const container = document.createElement('div');
        container.id = 'my-pet-container';
        container.style.cssText = `
            position: fixed;
            bottom: ${yPosition}px;
            left: 0;
            width: 100%;
            height: 100px;
            z-index: 9999;
            pointer-events: none;
            overflow: hidden;
        `;

        // Create pets based on selections
        selections.forEach((petType, index) => {
            const pet = createPet(petType, index, speed, selectedCat, motionMode);
            container.appendChild(pet);
        });

        // Add container to page
        document.body.appendChild(container);

        // Inject CSS animations with custom speed
        injectPetStyles(speed);

        // Hover interactions: parade mode wires them up inside startPositionTracking
        // (so it can pause/resume the rAF loop). Static modes need them attached
        // separately — same hover-pop, no pause/resume callbacks needed.
        if (motionMode === 'parade') {
            stopParade = startPositionTracking(container, speed);
        } else {
            container.querySelectorAll('.my-pet-animal').forEach(function(pet) {
                attachHoverEffects(pet);
            });
        }

        // Schedule periodic motivational messages on the first pet
        const firstPet = container.querySelector('.my-pet-animal');
        if (firstPet) {
            scheduleMotivationalMessages(firstPet);
        }
    }

    // ---- Two-pose sprites -------------------------------------------------
    // A pet may ship a second animation at `pets/<id>-walk.png`, used only
    // while parading; `pets/<id>.png` is the stay pose and is also what the
    // popup picker shows. The presence of the -walk file is what marks a pet
    // as animated, so there is no registry to keep in sync — drop the asset
    // in and the pet upgrades itself. Probing mirrors popup.js: load and see.
    // In left/right modes the probe also stands in for "the stay pose is an
    // APNG" (that decides dropping the CSS bob): the two ship together.
    const walkAssetProbes = new Map();

    function hasWalkAsset(petId) {
        if (!walkAssetProbes.has(petId)) {
            walkAssetProbes.set(petId, new Promise((resolve) => {
                const probe = new Image();
                probe.onload = () => resolve(true);
                probe.onerror = () => resolve(false);
                probe.src = chrome.runtime.getURL(`pets/${petId}-walk.png`);
            }));
        }
        return walkAssetProbes.get(petId);
    }

    // Largest on-screen size of a sprite. Each pose keeps its own aspect, so a
    // sitting cat is tall and narrow and a flying bird or a lying rabbit is wide —
    // fitting both into one square shrank the wide ones and floated them.
    const SPRITE_BOX = { width: 80, height: 60 };

    // Sizes the pet element to the sprite, so the image fills it exactly: the
    // bottom edge is the ground line and the width is what parade travels on.
    function fitSprite(petEl, img) {
        const w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) return;
        const scale = Math.min(SPRITE_BOX.width / w, SPRITE_BOX.height / h);
        // Kept on the element so the parade loop never has to read layout.
        petEl.spriteWidth = Math.round(w * scale);
        petEl.style.width = `${petEl.spriteWidth}px`;
        petEl.style.height = `${Math.round(h * scale)}px`;
    }

    // Paints the stay pose immediately so there is never an empty frame, then
    // upgrades to the walk animation once we know the asset exists.
    function applyPetPose(petEl, petImg, petId, motionMode) {
        petImg.onload = () => fitSprite(petEl, petImg);
        petImg.src = chrome.runtime.getURL(`pets/${petId}.png`);
        hasWalkAsset(petId).then((animated) => {
            if (!animated) return;            // legacy single-image pet, keep the CSS bob
            petEl.classList.add('my-pet-animated');
            if (motionMode === 'parade') {
                petImg.src = chrome.runtime.getURL(`pets/${petId}-walk.png`);
            }
        });
    }

    // Create individual pet element
    function createPet(petType, index, speed, selectedCat, motionMode) {
        const pet = document.createElement('div');
        pet.id = `my-pet-${petType}`;
        pet.className = `my-pet-animal my-pet-${petType}`;
        pet.dataset.petId = selectedCat;
        
        // Get pet definition from PetManager
        const petDef = PetManager.getPet(petType);
        if (!petDef) {
            console.error(`Pet type '${petType}' not found!`);
            return pet;
        }
        
        // Create animated pet content
        const petContent = document.createElement('div');
        petContent.className = `my-pet-sprite my-pet-${petType}-sprite`;
        petContent.innerHTML = petDef.html();
        
        // If it's a PNG-based pet, set the image source based on selected cat
        if (petDef.type === 'png') {
            const petImg = petContent.querySelector('.pet-image');
            if (petImg) {
                applyPetPose(pet, petImg, selectedCat, motionMode);
            }
        }

        // Static right-hand placement faces the pet inward, back at the page.
        // Each transform has its own element so none overrides another: the
        // parade moves the pet element, hover scales .my-pet-sprite, and the
        // mirror lives on .pet-image-container.
        if (motionMode === 'right') {
            pet.classList.add('my-pet-face-left');
        }
        
        pet.appendChild(petContent);

        // Compute horizontal placement based on motion mode.
        // Static modes sit 25px from the edge so the hover scale-up (1.5×,
        // from the feet) has room sideways inside the container's
        // overflow: hidden.
        let horizontalCSS;
        if (motionMode === 'left') {
            horizontalCSS = 'left: 25px;';
        } else if (motionMode === 'right') {
            horizontalCSS = 'right: 25px;';
        } else {
            // parade — the loop moves it with translateX, starting off-screen
            horizontalCSS = `left: 0; transform: translateX(-${SPRITE_BOX.width}px); will-change: transform;`;
        }

        // Position and style. 60×60 holds the place until the sprite loads and
        // fitSprite() gives the element the sprite's own size.
        pet.style.cssText = `
            position: absolute;
            width: 60px;
            height: 60px;
            bottom: ${index * 50}px;
            ${horizontalCSS}
            pointer-events: auto;
            cursor: pointer;
            user-select: none;
        `;

        // Click to pet — spawns floating hearts (works in all motion modes)
        pet.addEventListener('click', function(e) {
            e.stopPropagation();
            spawnHearts(this);
        });

        return pet;
    }

    // Motivational messages — shown periodically in a speech bubble above the pet
    const MOTIVATIONAL_MESSAGES = [
        "You're doing great! 🌟",
        "Take a deep breath. You got this!",
        "Time for a stretch break? 🧘",
        "Stay hydrated! 💧",
        "Small steps, big progress.",
        "You're stronger than you think.",
        "One task at a time. ✨",
        "Don't forget to smile 😊",
        "Be kind to yourself today.",
        "Almost there — keep going!",
        "Look how far you've come.",
        "Your effort matters.",
        "Take a moment for you.",
        "Progress over perfection.",
        "You make the day brighter 🌈"
    ];

    const MOTIVATION_FIRST_DELAY_MS = 30 * 1000;       // first message after 30s
    const MOTIVATION_MIN_INTERVAL_MS = 2 * 60 * 1000;  // then every 2–5 min
    const MOTIVATION_MAX_INTERVAL_MS = 5 * 60 * 1000;
    const MOTIVATION_BUBBLE_DURATION_MS = 5000;        // visible for 5s

    let motivationTimerId = null;

    function showMotivationalMessage(petEl) {
        if (!petEl.isConnected) return;

        const bubble = document.createElement('div');
        bubble.className = `my-pet-bubble theme-${currentTheme}`;
        bubble.textContent = MOTIVATIONAL_MESSAGES[Math.floor(Math.random() * MOTIVATIONAL_MESSAGES.length)];
        bubble.style.animation = 'my-pet-bubble-in 0.3s ease-out forwards';
        document.body.appendChild(bubble);

        // Track the pet position every frame so the bubble walks alongside it
        // in parade mode (no-op cost in static modes — pet rect doesn't change).
        let trackingActive = true;
        function trackPosition() {
            if (!trackingActive || !petEl.isConnected) {
                trackingActive = false;
                return;
            }
            const petRect = petEl.getBoundingClientRect();
            bubble.style.left = `${petRect.left + petRect.width / 2}px`;
            bubble.style.top = `${petRect.top - 60}px`;
            requestAnimationFrame(trackPosition);
        }
        trackPosition();

        setTimeout(() => {
            bubble.style.animation = 'my-pet-bubble-out 0.4s ease-in forwards';
            setTimeout(() => {
                trackingActive = false;
                bubble.remove();
            }, 400);
        }, MOTIVATION_BUBBLE_DURATION_MS);
    }

    function scheduleMotivationalMessages(petEl) {
        // Clear any prior schedule (e.g., when storage changes re-render the parade)
        if (motivationTimerId) {
            clearTimeout(motivationTimerId);
            motivationTimerId = null;
        }

        const tick = () => {
            showMotivationalMessage(petEl);
            const nextDelay = MOTIVATION_MIN_INTERVAL_MS +
                Math.random() * (MOTIVATION_MAX_INTERVAL_MS - MOTIVATION_MIN_INTERVAL_MS);
            motivationTimerId = setTimeout(tick, nextDelay);
        };

        motivationTimerId = setTimeout(tick, MOTIVATION_FIRST_DELAY_MS);
    }

    // Spawn floating hearts above a pet when clicked.
    // Appended to <body> with position: fixed so they escape the
    // 100px-tall #my-pet-container clip and can soar above the pet.
    function spawnHearts(petEl) {
        const petRect = petEl.getBoundingClientRect();
        const baseX = petRect.left + petRect.width / 2;
        const baseY = petRect.top;

        const HEART_EMOJIS = ['❤️', '💖', '💕', '💗', '💓'];

        for (let i = 0; i < 5; i++) {
            const heart = document.createElement('div');
            heart.className = 'my-pet-heart';
            heart.textContent = HEART_EMOJIS[Math.floor(Math.random() * HEART_EMOJIS.length)];
            const offsetX = (Math.random() - 0.5) * 60;
            const delay = i * 80;
            heart.style.left = `${baseX + offsetX}px`;
            heart.style.top = `${baseY}px`;
            heart.style.animation = `my-pet-heart-float 1.6s ease-out ${delay}ms forwards`;
            document.body.appendChild(heart);
            setTimeout(() => heart.remove(), 2000 + delay);
        }
    }


    // Inject CSS styles for animations
    function injectPetStyles(speed) {
        // Remove existing styles if any
        const existingStyle = document.getElementById('my-pet-styles');
        if (existingStyle) {
            existingStyle.remove();
        }

        const style = document.createElement('style');
        style.id = 'my-pet-styles';
        // Base animations
        const baseCSS = `
            @keyframes tail-wag {
                0%, 100% { transform: rotate(-10deg); }
                50% { transform: rotate(10deg); }
            }

            @keyframes leg-walk {
                0%, 100% { transform: rotate(0deg); }
                25% { transform: rotate(-15deg); }
                50% { transform: rotate(0deg); }
                75% { transform: rotate(15deg); }
            }

            /* Animated (APNG) pets carry their own motion in their frames —
               the CSS bob would double up and read as a stutter. */
            .my-pet-animated .pet-image {
                animation: none !important;
            }

            /* Mirror the sprite when parked on the right edge. */
            .my-pet-face-left .pet-image-container {
                transform: scaleX(-1);
            }

            @keyframes my-pet-heart-float {
                0%   { opacity: 0; transform: translate(-50%, 0) scale(0.4); }
                15%  { opacity: 1; transform: translate(-50%, -20px) scale(1); }
                100% { opacity: 0; transform: translate(-50%, -140px) scale(1.2); }
            }

            .my-pet-heart {
                position: fixed;
                font-size: 24px;
                pointer-events: none;
                user-select: none;
                z-index: 10000;
                will-change: transform, opacity;
            }

            @keyframes my-pet-bubble-in {
                0%   { opacity: 0; transform: translate(-50%, 8px) scale(0.85); }
                100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
            }

            @keyframes my-pet-bubble-out {
                0%   { opacity: 1; transform: translate(-50%, 0) scale(1); }
                100% { opacity: 0; transform: translate(-50%, -6px) scale(0.95); }
            }

            /* Thought bubble — cloud-like rounded shape with two trailing dots
               leading down to the pet, à la comic-strip "thinking" speech bubble. */
            .my-pet-bubble {
                position: fixed;
                max-width: 200px;
                padding: 12px 18px;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                font-size: 13px;
                font-weight: 500;
                line-height: 1.4;
                border-radius: 26px;
                pointer-events: none;
                user-select: none;
                white-space: normal;
                text-align: center;
                z-index: 10001;
            }

            /* Bigger trailing dot — sits just below the bubble */
            .my-pet-bubble::before {
                content: '';
                position: absolute;
                bottom: -12px;
                left: 50%;
                transform: translateX(-50%);
                width: 14px;
                height: 14px;
                border-radius: 50%;
            }

            /* Smaller trailing dot — sits below the bigger one, closer to the pet */
            .my-pet-bubble::after {
                content: '';
                position: absolute;
                bottom: -28px;
                left: 50%;
                transform: translateX(-50%);
                width: 8px;
                height: 8px;
                border-radius: 50%;
            }

            /* Light theme */
            .my-pet-bubble.theme-light {
                background: #ffffff;
                color: #2c3e50;
                box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
            }
            .my-pet-bubble.theme-light::before,
            .my-pet-bubble.theme-light::after {
                background: #ffffff;
                box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15);
            }

            /* Dark theme */
            .my-pet-bubble.theme-dark {
                background: #2a2e36;
                color: #f0f0f0;
                box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
            }
            .my-pet-bubble.theme-dark::before,
            .my-pet-bubble.theme-dark::after {
                background: #2a2e36;
                box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
            }

            /* The hover pop eases on the sprite, never on the pet element: the
               parade moves that every frame and must not be tweened. */
            .my-pet-animal .my-pet-sprite {
                transition: transform 0.3s ease;
            }

            .my-pet-animal:hover {
                cursor: pointer;
            }
        `;
        
        // Get all pet CSS dynamically
        const petCSS = PetManager.getAllCSS();
        
        style.textContent = baseCSS + '\n' + petCSS;

        document.head.appendChild(style);
    }


    // Attach hover-pop visual effects (scale-up, z-index, image-animation swap).
    // Used by both parade and static modes; the optional onPause/onResume
    // callbacks let parade mode pause/resume its rAF loop on hover.
    function attachHoverEffects(petEl, onPause, onResume) {
        let isHovered = false;

        petEl.addEventListener('mouseenter', function() {
            if (isHovered) return;
            isHovered = true;

            // Scale the sprite, not the pet: the parade owns the pet's transform.
            const sprite = this.querySelector('.my-pet-sprite');
            if (sprite) sprite.style.setProperty('transform', 'scale(1.5)', 'important');
            this.style.setProperty('z-index', '10000', 'important');

            try {
                const petType = this.id.replace('my-pet-', '');
                const petDef = PetManager.getPet(petType);
                // Animated pets animate themselves — swapping in a CSS keyframe
                // would fight their own frames.
                if (petDef?.type === 'png' && !this.classList.contains('my-pet-animated')) {
                    const petImg = this.querySelector('.pet-image');
                    if (petImg) {
                        petImg.style.animation = 'pet-hover 0.5s ease-in-out infinite';
                    }
                }
            } catch (error) {
                console.error('Error in hover effect:', error);
            }

            if (onPause) onPause();
        });

        petEl.addEventListener('mouseleave', function() {
            if (!isHovered) return;
            isHovered = false;

            const sprite = this.querySelector('.my-pet-sprite');
            if (sprite) sprite.style.setProperty('transform', 'scale(1)', 'important');
            this.style.setProperty('z-index', 'auto', 'important');

            try {
                const petType = this.id.replace('my-pet-', '');
                const petDef = PetManager.getPet(petType);
                if (petDef?.type === 'png' && !this.classList.contains('my-pet-animated')) {
                    const petImg = this.querySelector('.pet-image');
                    if (petImg) {
                        petImg.style.animation = 'pet-walk 0.8s ease-in-out infinite';
                    }
                }
            } catch (error) {
                console.error('Error in unhover effect:', error);
            }

            if (onResume) onResume();
        });
    }

    // Parade mode: drives pet position via rAF and uses attachHoverEffects
    // with pause/resume callbacks so hovering freezes the parade.
    // Returns a function that stops every loop and pending start it created.
    function startPositionTracking(container, speed) {
        const pets = container.querySelectorAll('.my-pet-animal');
        const stops = [];

        pets.forEach((pet, index) => {
            let animationId = null;
            let startTimer = null;
            let lastTs = null;
            let front = 0;          // x of the pet's nose; 0 = just off the left edge
            let isPaused = false;
            let stopped = false;

            // An animated pet walks at its gait's own pace, so its feet stay
            // planted; a single-image pet keeps crossing the screen in `speed` s.
            const velocity = (width) => pet.classList.contains('my-pet-animated')
                ? PetManager.getPace(pet.dataset.petId) * width
                : (window.innerWidth + width) / speed;

            // Integrates distance per frame instead of deriving it from elapsed
            // time, so a pace or width change (the walk pose loading) never jumps.
            // It tracks the nose, not the left edge: when the walk sprite loads
            // wider than the placeholder, the pet grows backwards off-screen
            // instead of popping its front into view.
            const animate = (ts) => {
                if (isPaused || stopped) return;
                if (!pet.isConnected) { stopped = true; return; }   // re-rendered or removed
                const width = pet.spriteWidth || 60;
                if (lastTs !== null) {
                    front += velocity(width) * Math.min((ts - lastTs) / 1000, 0.1);
                }
                lastTs = ts;
                if (front - width > window.innerWidth) front = 0;   // walk back in from the left
                pet.style.transform = `translateX(${front - width}px)`;
                animationId = requestAnimationFrame(animate);
            };

            startTimer = setTimeout(() => { animationId = requestAnimationFrame(animate); }, index * 2000);

            stops.push(() => {
                stopped = true;
                clearTimeout(startTimer);
                if (animationId) cancelAnimationFrame(animationId);
            });

            attachHoverEffects(pet,
                function onPause() {
                    isPaused = true;
                    if (animationId) {
                        cancelAnimationFrame(animationId);
                        animationId = null;
                    }
                },
                function onResume() {
                    if (stopped) return;
                    isPaused = false;
                    lastTs = null;
                    animationId = requestAnimationFrame(animate);
                }
            );
        });

        return () => stops.forEach((stop) => stop());
    }

    // Listen for storage changes to update pets dynamically
    chrome.storage.onChanged.addListener(function(changes, namespace) {
        if (namespace !== 'sync') return;

        // Theme can change independently of the pet config — pick up new value
        // for the next bubble without re-rendering the parade.
        if (changes['my-pet-theme']) {
            currentTheme = resolveTheme(changes['my-pet-theme'].newValue);
        }

        if (changes['my-pet-selections'] || changes['my-pet-enabled'] || changes['my-pet-y-position'] || changes['my-pet-speed'] || changes['my-pet-selected-cat'] || changes['my-pet-motion-mode']) {
            chrome.storage.sync.get(['my-pet-selections', 'my-pet-enabled', 'my-pet-y-position', 'my-pet-speed', 'my-pet-selected-cat', 'my-pet-motion-mode'], function(result) {
                const selections = result['my-pet-selections'] || [];
                const isEnabled = result['my-pet-enabled'] || false;
                const yPosition = result['my-pet-y-position'] || 0;
                const speed = result['my-pet-speed'] || 10;
                const selectedCat = result['my-pet-selected-cat'] || 'cat-1';
                const motionMode = result['my-pet-motion-mode'] || 'parade';

                if (isEnabled && selections.length > 0) {
                    createPetParade(selections, yPosition, speed, selectedCat, motionMode);
                } else {
                    removePets();
                }
            });
        }
    });

})();
