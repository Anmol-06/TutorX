/**
 * Persistence layer for the decomposed syllabus topic tree.
 * 
 * Each tree is keyed by studentId + subject so multiple students (or
 * the same student across subjects) can each have their own stored map.
 * This becomes the master "syllabus map" that all later generation
 * pipeline stages iterate over.
 */

const KEY_PREFIX = 'tutorx_syllabus_';

function _buildKey(studentId, subject) {
    const safeSubject = (subject || 'general').toLowerCase().replace(/\s+/g, '_');
    return `${KEY_PREFIX}${studentId}_${safeSubject}`;
}

/**
 * Save a decomposed syllabus tree to localStorage.
 * @param {string} studentId
 * @param {string} subject
 * @param {Object} tree — the full { units: [...] } object from the API
 */
export function saveSyllabusTree(studentId, subject, tree) {
    try {
        const payload = {
            tree,
            studentId,
            subject,
            savedAt: new Date().toISOString(),
        };
        localStorage.setItem(_buildKey(studentId, subject), JSON.stringify(payload));
    } catch (e) {
        console.error('Error saving syllabus tree', e);
    }
}

/**
 * Retrieve a previously saved syllabus tree from localStorage.
 * @param {string} studentId
 * @param {string} subject
 * @returns {{ tree: Object, studentId: string, subject: string, savedAt: string } | null}
 */
export function getSyllabusTree(studentId, subject) {
    try {
        const raw = localStorage.getItem(_buildKey(studentId, subject));
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        console.error('Error reading syllabus tree', e);
        return null;
    }
}

/**
 * Retrieve all previously saved syllabus trees for a specific student.
 * @param {string} studentId
 * @returns {Array<{ tree: Object, studentId: string, subject: string, savedAt: string }>}
 */
export function getAllSyllabusTrees(studentId) {
    const trees = [];
    try {
        const prefix = `${KEY_PREFIX}${studentId}_`;
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(prefix)) {
                const raw = localStorage.getItem(key);
                if (raw) {
                    trees.push(JSON.parse(raw));
                }
            }
        }
    } catch (e) {
        console.error('Error reading all syllabus trees', e);
    }
    // Sort newest first by savedAt
    return trees.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
}
