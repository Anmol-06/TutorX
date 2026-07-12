const http = require('http');
const req = http.request({
    hostname: '127.0.0.1',
    port: 8000,
    path: '/api/generate-topic-content',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
}, (res) => {
    let data = '';
    res.on('data', chunk => {
        data += chunk.toString();
        console.log("Chunk received:", chunk.toString());
    });
    res.on('end', () => {
        console.log("Finished.");
    });
});
req.write(JSON.stringify({
    topicId: 'u1_t1',
    topicTitle: 'Overview of Photosynthesis',
    subtopics: ['The Light-Dependent Reactions', 'Chloroplast Structure and Pigments'],
    complexityLevel: 'Intermediate',
    needsDiagram: true,
    needsEquations: true,
    context_block: 'test',
    unitTitle: 'test'
}));
req.end();
