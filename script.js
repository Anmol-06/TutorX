document.addEventListener('DOMContentLoaded', () => {
    const topicInput = document.getElementById('topic-input');
    const vibeBtns = document.querySelectorAll('.vibe-btn');
    const generateBtn = document.getElementById('generate-btn');
    const loadingSpinner = document.getElementById('loading-spinner');
    
    const explanationContainer = document.getElementById('explanation-container');
    const explanationContent = document.getElementById('explanation-content');
    const typingIndicator = document.getElementById('typing-indicator');
    
    const quizContainer = document.getElementById('quiz-container');
    const quizLoading = document.getElementById('quiz-loading');
    const quizQuestions = document.getElementById('quiz-questions');
    const quizResults = document.getElementById('quiz-results');
    const scoreDisplay = document.getElementById('score-display');
    const scoreMessage = document.getElementById('score-message');
    const retryBtn = document.getElementById('retry-btn');
    const speakBtn = document.getElementById('speak-btn');

    let selectedVibe = 'Strict Academic';
    let fullExplanationText = "";
    let isSpeaking = false;
    
    // Vibe selection logic
    vibeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            vibeBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedVibe = btn.dataset.vibe;
        });
    });

    // Simple markdown to HTML parser for the explanation
    function parseMarkdown(text) {
        let html = text;
        // Bold
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        // Italic
        html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
        // Headers
        html = html.replace(/^### (.*$)/gim, '<h3 class="text-xl font-bold mt-4 mb-2">$1</h3>');
        html = html.replace(/^## (.*$)/gim, '<h2 class="text-2xl font-bold mt-5 mb-3">$1</h2>');
        html = html.replace(/^# (.*$)/gim, '<h1 class="text-3xl font-bold mt-6 mb-4">$1</h1>');
        return html;
    }

    generateBtn.addEventListener('click', async () => {
        const topic = topicInput.value.trim();
        if (!topic) {
            alert('Please enter a topic to learn.');
            return;
        }

        // Reset UI
        explanationContainer.classList.remove('hidden');
        quizContainer.classList.add('hidden');
        explanationContent.innerHTML = '';
        fullExplanationText = '';
        
        generateBtn.disabled = true;
        loadingSpinner.classList.remove('hidden');
        typingIndicator.classList.remove('hidden');
        speakBtn.classList.add('hidden');
        window.speechSynthesis.cancel();
        isSpeaking = false;

        try {
            // Using fetch to read SSE stream
            // In a real app, you might use the native EventSource if it was a GET request,
            // but for POST with a payload, reading the stream manually is better.
            const response = await fetch('/api/explain', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ topic, vibe: selectedVibe })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n\n');
                
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.replace('data: ', '').trim();
                        if (dataStr === '[DONE]') {
                            break;
                        }
                        if (dataStr) {
                            try {
                                const data = JSON.parse(dataStr);
                                if (data.error) {
                                    explanationContent.innerHTML += `<div class="text-red-400 mt-2">Error: ${data.error}</div>`;
                                } else if (data.text) {
                                    fullExplanationText += data.text;
                                    // Progressive rendering
                                    explanationContent.innerHTML = parseMarkdown(fullExplanationText);
                                }
                            } catch (e) {
                                console.error("Error parsing JSON chunk:", e, dataStr);
                            }
                        }
                    }
                }
            }
            
            // Finished streaming
            typingIndicator.classList.add('hidden');
            speakBtn.classList.remove('hidden');
            
            // Trigger Quiz Generation
            generateQuiz(fullExplanationText);

        } catch (error) {
            console.error('Error fetching explanation:', error);
            explanationContent.innerHTML = `<div class="text-red-400">Failed to generate explanation. Ensure your API server is running and the Gemini API key is correct.</div>`;
            typingIndicator.classList.add('hidden');
        } finally {
            generateBtn.disabled = false;
            loadingSpinner.classList.add('hidden');
        }
    });

    speakBtn.addEventListener('click', () => {
        if (!fullExplanationText) return;

        if (window.speechSynthesis.speaking) {
            if (isSpeaking) {
                window.speechSynthesis.pause();
                isSpeaking = false;
                speakBtn.classList.add('text-slate-400');
                speakBtn.classList.remove('text-brand-400');
            } else {
                window.speechSynthesis.resume();
                isSpeaking = true;
                speakBtn.classList.add('text-brand-400');
                speakBtn.classList.remove('text-slate-400');
            }
        } else {
            // Strip markdown formatting for cleaner speech
            const cleanText = fullExplanationText.replace(/[*#]/g, '');
            const utterance = new SpeechSynthesisUtterance(cleanText);
            
            // Tweak voice based on vibe
            if (selectedVibe === "Strict Academic") {
                utterance.pitch = 0.8;
                utterance.rate = 0.9;
            } else if (selectedVibe === "Gen Z Slang") {
                utterance.rate = 1.1;
                utterance.pitch = 1.1;
            } else if (selectedVibe === "Explain Like I'm 5") {
                utterance.pitch = 1.3;
                utterance.rate = 0.95;
            }

            utterance.onend = () => {
                isSpeaking = false;
                speakBtn.classList.add('text-brand-400');
                speakBtn.classList.remove('text-slate-400');
            };

            window.speechSynthesis.speak(utterance);
            isSpeaking = true;
            speakBtn.classList.add('text-brand-400');
            speakBtn.classList.remove('text-slate-400');
        }
    });

    async function generateQuiz(explanation) {
        quizContainer.classList.remove('hidden');
        quizLoading.classList.remove('hidden');
        quizQuestions.innerHTML = '';
        quizResults.classList.add('hidden');

        try {
            const response = await fetch('/api/quiz', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ explanation })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const quizData = await response.json();
            renderQuiz(quizData.questions);
            
        } catch (error) {
            console.error('Error fetching quiz:', error);
            quizQuestions.innerHTML = `<div class="text-red-400 p-4 bg-red-400/10 rounded-lg">Failed to generate quiz. Please check console for details.</div>`;
        } finally {
            quizLoading.classList.add('hidden');
        }
    }

    let currentQuizQuestions = [];
    let userAnswers = [];

    function renderQuiz(questions) {
        currentQuizQuestions = questions;
        userAnswers = new Array(questions.length).fill(null);
        quizQuestions.innerHTML = '';

        questions.forEach((q, index) => {
            const qDiv = document.createElement('div');
            qDiv.className = 'space-y-3';
            
            const qTitle = document.createElement('h3');
            qTitle.className = 'text-lg font-medium text-white';
            qTitle.textContent = `${index + 1}. ${q.question}`;
            qDiv.appendChild(qTitle);

            const optionsGrid = document.createElement('div');
            optionsGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-3';

            q.options.forEach((optText, optIndex) => {
                const btn = document.createElement('button');
                btn.className = 'quiz-option text-left p-4 rounded-xl border border-slate-700 bg-slate-800/50 hover:bg-slate-700/80 hover:border-slate-500 transition-all';
                btn.textContent = optText;
                
                btn.addEventListener('click', () => {
                    // Prevent changing answer after it's selected
                    if (userAnswers[index] !== null) return;
                    
                    userAnswers[index] = optIndex;
                    
                    // Style selection
                    const isCorrect = optIndex === q.correct_answer_index;
                    
                    // Disable all buttons in this question
                    const allBtns = optionsGrid.querySelectorAll('button');
                    allBtns.forEach((b, i) => {
                        b.disabled = true;
                        b.classList.remove('hover:bg-slate-700/80', 'hover:border-slate-500', 'cursor-pointer');
                        b.classList.add('cursor-default');
                        
                        if (i === q.correct_answer_index) {
                            // Highlight correct answer in green
                            b.classList.remove('border-slate-700', 'bg-slate-800/50');
                            b.classList.add('border-green-500', 'bg-green-500/20', 'text-green-100');
                        } else if (i === optIndex && !isCorrect) {
                            // Highlight wrong selected answer in red
                            b.classList.remove('border-slate-700', 'bg-slate-800/50');
                            b.classList.add('border-red-500', 'bg-red-500/20', 'text-red-100');
                        } else {
                            // Dim others
                            b.classList.add('opacity-50');
                        }
                    });

                    checkQuizCompletion();
                });

                optionsGrid.appendChild(btn);
            });

            qDiv.appendChild(optionsGrid);
            quizQuestions.appendChild(qDiv);
        });
    }

    function checkQuizCompletion() {
        if (!userAnswers.includes(null)) {
            // All answered
            let correctCount = 0;
            userAnswers.forEach((ans, idx) => {
                if (ans === currentQuizQuestions[idx].correct_answer_index) {
                    correctCount++;
                }
            });

            quizResults.classList.remove('hidden');
            
            // Remove any previous color classes
            scoreDisplay.className = 'text-2xl font-bold mb-2';
            
            scoreDisplay.textContent = `You scored ${correctCount} out of ${currentQuizQuestions.length}!`;
            
            if (correctCount === currentQuizQuestions.length) {
                scoreMessage.textContent = "Perfect! You've mastered this concept.";
                scoreDisplay.classList.add('text-green-400');
            } else if (correctCount > 0) {
                scoreMessage.textContent = "Good job! Review the explanation to fill in the gaps.";
                scoreDisplay.classList.add('text-brand-400');
            } else {
                scoreMessage.textContent = "Keep learning! Try generating the explanation with a different vibe.";
                scoreDisplay.classList.add('text-yellow-400');
            }
        }
    }

    retryBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => {
            topicInput.focus();
            topicInput.select();
        }, 500);
    });
});
