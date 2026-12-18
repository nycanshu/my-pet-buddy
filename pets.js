// My Pet Buddy - Pet Definitions
//
// Every pet is the same PNG sprite renderer. The species you see is carried by
// the chosen image (dog-8, cat-3, rabbit-5, ...), not by bespoke markup — so
// adding a species needs art, not code:
//
//   1. Drop pets/<species>-1.png (the stay pose) into pets/
//   2. Optionally add pets/<species>-1-walk.png for a parade animation
//   3. Add the species to PET_TYPES in popup.js, and its gait to SPECIES_GAIT
//      below (PETS only needs it if the species should render on its own)
//
// Animated pets (APNG) carry their own motion in their frames; content.js
// tags those with .my-pet-animated and suppresses the CSS bob below.

const pngPet = (name, emoji, color) => ({
    name,
    emoji,
    color,
    size: { width: 60, height: 60 },
    type: 'png',
    animations: {
        walk: 'pet-walk',
        hover: 'pet-hover',
        idle: 'pet-idle'
    },
    html: () => `
            <div class="pet-image-container">
                <img class="pet-image" src="" alt="" />
            </div>
        `,
    // Styling is identical for every species, so it is emitted once by
    // getAllCSS() rather than repeated per type.
    css: () => ''
});

const PETS = {
    cat: pngPet('Cat', '🐱', '#ff9500'),
    dog: pngPet('Dog', '🐶', '#8b5a2b'),
    bird: pngPet('Bird', '🐦', '#87ceeb'),
    rabbit: pngPet('Rabbit', '🐰', '#d9a7c7'),
    hamster: pngPet('Hamster', '🐹', '#c9a227')
};

// Ground pace of each gait, in body widths per second. A walk APNG animates in
// place, so the parade has to move the pet exactly as far as its feet push,
// or the feet slide. Values follow the art: the quadruped walk prompt moves a
// planted paw back ~4% of a cell per frame, 8 frames per 1 s cycle = 32% of a
// cell; the body spans ~80% of its cell, so that is 0.32 / 0.8 = 0.4 widths/s.
const GAIT_PACE = { walk: 0.4, waddle: 0.5, hop: 1.2, fly: 1.5, glide: 0.25 };

// Gait per pet: the species default, then the pets drawn differently.
const SPECIES_GAIT = { cat: 'walk', dog: 'walk', bird: 'fly', rabbit: 'hop', hamster: 'waddle' };
const PET_GAIT = {
    'cat-5': 'waddle', 'cat-6': 'waddle',   // cartoon cats drawn standing on two legs
    'hamster-3': 'walk',                    // the one hamster on all fours
    'bird-5': 'glide'                       // the swan swims
};

// Shared sprite styling. Scoped to .my-pet-animal (which every pet element
// carries) so it applies to all species from a single copy.
const SHARED_PET_CSS = `
            @keyframes pet-walk {
                0%, 100% { transform: translateY(0px); }
                25% { transform: translateY(-3px); }
                50% { transform: translateY(0px); }
                75% { transform: translateY(-1px); }
            }

            @keyframes pet-hover {
                0%, 100% { transform: scale(1); }
                50% { transform: scale(1.2); }
            }

            @keyframes pet-idle {
                0%, 100% { transform: translateY(0px); }
                50% { transform: translateY(-1px); }
            }

            /* Hover scales grow from the feet, so the pet rises into the page
               instead of sinking under the container's bottom edge. */
            .my-pet-animal .my-pet-sprite,
            .my-pet-animal .pet-image {
                transform-origin: 50% 100%;
            }

            /* content.js sizes the pet element to the sprite's own aspect, so the
               image fills it exactly and its bottom edge is the ground line. Every
               wrapper down to the image needs a definite height for that: without
               one, height: 100% falls back to the image's ratio and overhangs. */
            .my-pet-animal .my-pet-sprite,
            .my-pet-animal .pet-image-container {
                position: relative;
                width: 100%;
                height: 100%;
                display: flex;
                align-items: flex-end;
                justify-content: center;
            }

            .my-pet-animal .pet-image {
                display: block;
                width: 100%;
                height: 100%;
                object-fit: contain;
                object-position: 50% 100%;
                animation: pet-walk 0.8s ease-in-out infinite;
                transition: transform 0.3s ease;
                cursor: pointer;
            }

            .my-pet-animal:hover .pet-image {
                animation: pet-hover 0.5s ease-in-out infinite;
                transform: scale(1.1);
            }
`;

// Pet management utilities
const PetManager = {
    // Get all available pets
    getAllPets: () => Object.keys(PETS),

    // Get pet definition by type
    getPet: (type) => PETS[type],

    // Get pet HTML
    getPetHTML: (type) => {
        const pet = PETS[type];
        return pet ? pet.html() : '';
    },

    // Get pet CSS
    getPetCSS: (type) => {
        const pet = PETS[type];
        return pet ? pet.css() : '';
    },

    // Get all CSS for all pets — the shared sprite styling plus anything a
    // individual definition chooses to add.
    getAllCSS: () => {
        return SHARED_PET_CSS + '\n' + Object.values(PETS)
            .map(pet => pet.css())
            .filter(Boolean)
            .join('\n');
    },

    // Parade pace of a pet id in body widths per second.
    getPace: (petId) => {
        const species = String(petId).split('-')[0];
        return GAIT_PACE[PET_GAIT[petId] || SPECIES_GAIT[species] || 'walk'];
    },

    // Add a new pet (for dynamic addition)
    addPet: (type, petDefinition) => {
        PETS[type] = petDefinition;
    }
};

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PETS, PetManager, pngPet, GAIT_PACE };
}
