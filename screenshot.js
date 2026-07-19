import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  // Set profile to null to trigger Onboarding
  await page.goto('http://localhost:5173');
  await page.evaluate(() => {
    window.localStorage.removeItem('tutorx_student_profile');
    window.localStorage.removeItem('tutorx_syllabus_cache');
  });
  await page.goto('http://localhost:5173');
  
  // Wait for Onboarding
  await page.waitForSelector('h2:has-text("Student Intake Profile")');
  
  // Desktop
  await page.setViewport({ width: 1280, height: 800 });
  await page.screenshot({ path: '/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/onboarding_after_desktop.png' });
  
  // Mobile
  await page.setViewport({ width: 375, height: 812 });
  await page.screenshot({ path: '/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/onboarding_after_mobile.png' });

  // Now, inject syllabus cache but NO completed tree.
  // Wait, syllabus tree is triggered by clicking complete setup. We can mock a profile and just let the app render SyllabusTree.
  await page.evaluate(() => {
    window.localStorage.setItem('tutorx_student_profile', JSON.stringify({
        studentId: 'user_123',
        gradeLevel: 'Undergrad Year 1-2',
        subject: 'Biology',
        topic: 'Cellular Respiration',
        priorKnowledgeLevel: 'New to this',
        learningStyle: 'Standard textbook',
        language: 'English'
    }));
    // We need to provide a decomposed tree in syllabus cache to show the SyllabusTree view.
    // If we just have profile, StudyDashboard might show, or it might try to decompose.
    // Let's see what happens.
  });
  await browser.close();
})();
