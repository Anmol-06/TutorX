/**
 * Formats the student profile into a clean text block for LLM system prompts.
 * This ensures structured, predictable data injection.
 * 
 * @param {Object} profile 
 * @returns {string} Formatted context block
 */
export function buildContextBlock(profile) {
    if (!profile) return "";
    
    return `STUDENT PROFILE:
- Grade/Level: ${profile.gradeLevel || 'Not specified'}
- Subject/Topic: ${profile.subject || 'Not specified'} — ${profile.topic || 'Not specified'}
- Prior Knowledge: ${profile.priorKnowledgeLevel || 'Not specified'} — ${profile.strengthWeaknessNotes || 'No notes provided'}
- Delivery Style: ${profile.learningStyle || 'Standard textbook'}
- Language: ${profile.language || 'English'}`;
}

export const PROFILE_STORAGE_KEY = 'tutorx_student_profile';

export function getStoredProfile() {
    try {
        const stored = localStorage.getItem(PROFILE_STORAGE_KEY);
        return stored ? JSON.parse(stored) : null;
    } catch (e) {
        console.error("Error reading profile from local storage", e);
        return null;
    }
}

export function saveProfile(profile) {
    try {
        profile.lastUpdated = new Date().toISOString();
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch (e) {
        console.error("Error saving profile to local storage", e);
    }
}
