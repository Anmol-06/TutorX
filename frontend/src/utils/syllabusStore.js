/**
 * Persistence layer for the decomposed syllabus topic tree.
 * Migrated to database for logged-in users.
 * This file now only provides backward compatibility to clear old localStorage data.
 */

const KEY_PREFIX = 'tutorx_syllabus_';

export function saveSyllabusTree(studentId, subject, tree) {
    // No-op: Logged-in users save via API, guests only use React state
}

export function getSyllabusTree(studentId, subject) {
    // No-op
    return null;
}

export function getAllSyllabusTrees(studentId) {
    // No-op: Fetched via API now
    return [];
}

export function clearSyllabusStore() {
    try {
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(KEY_PREFIX)) {
                keysToRemove.push(key);
            }
        }
        keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch (e) {
        console.error('Error clearing syllabus store', e);
    }
}
