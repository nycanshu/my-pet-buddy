// My Pet Buddy - Pet Definitions
//
// Every pet is the same PNG sprite renderer. The species you see is carried by
// the chosen image (dog-8, cat-3, rabbit-5, ...), not by bespoke markup — so
// adding a species needs art, not code:
//
//   1. Drop pets/<species>-1.png (the stay pose) into pets/
//   2. Optionally add pets/<species>-1-walk.png for a parade animation
//   3. Add the species to PET_TYPES in popup.js and to PETS below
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
                <img class="pet-image" src="" alt="${name}" />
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

            .my-pet-animal .pet-image-container {
                position: relative;
                width: 100%;
                height: 100%;
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .my-pet-animal .pet-image {
                width: 60px;
                height: 60px;
                object-fit: contain;
                animation: pet-walk 0.8s ease-in-out infinite;
                transition: all 0.3s ease;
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

    // Add a new pet (for dynamic addition)
    addPet: (type, petDefinition) => {
        PETS[type] = petDefinition;
    }
};

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PETS, PetManager, pngPet };
}
