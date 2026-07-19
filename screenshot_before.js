import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  
  const captureScreenshots = async (width, prefix) => {
    const context = await browser.newContext({
      viewport: { width: width, height: width === 375 ? 812 : 800 }
    });
    const page = await context.newPage();
    
    // Clear state
    await page.goto('http://localhost:5173');
    await page.evaluate(() => {
      window.localStorage.removeItem('tutorx_student_profile');
      window.localStorage.removeItem('tutorx_syllabus_cache');
    });
    
    // Click Start Learning
    await page.goto('http://localhost:5173');
    await page.waitForSelector('text=Start Learning');
    await page.click('text=Start Learning');

    // Wait for Onboarding
    await page.waitForSelector('h2:has-text("Student Intake Profile")');
    await page.waitForTimeout(500); // Let fonts load
    await page.screenshot({ path: `/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/onboarding_before_${prefix}.png` });

    // Click through Onboarding Step 1
    await page.click('button:has-text("High School")');
    await page.click('button:has-text("Next Step")');

    // Step 2
    await page.fill('input[placeholder="e.g. Physics, History, Computer Science"]', 'Physics');
    await page.fill('textarea[placeholder="e.g. Newton\'s Laws of Motion, or paste syllabus here..."]', 'Newton\'s Laws of Motion');
    await page.click('button:has-text("Next Step")');

    // Step 3
    await page.click('button:has-text("New to this")');
    await page.click('button:has-text("Next Step")');

    // Step 4
    await page.click('button:has-text("Complete Setup")');

    // Wait for SyllabusInput
    await page.waitForSelector('button:has-text("Decompose into Topic Tree")', { timeout: 15000 });
    await page.click('button:has-text("Decompose into Topic Tree")');

    // Wait for Syllabus Tree (the API call will take a few seconds)
    await page.waitForSelector('h2:has-text("Your Learning Map")', { timeout: 30000 });
    await page.waitForTimeout(500); // Render settle
    await page.screenshot({ path: `/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/syllabus_tree_before_${prefix}.png` });

    // Click Confirm
    await page.click('button:has-text("Confirm")');

    // Wait for Study Dashboard
    await page.waitForSelector('h2:has-text("Syllabus")', { timeout: 15000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/study_dashboard_before_${prefix}.png` });

    await context.close();
  };

  try {
    await captureScreenshots(1280, 'desktop');
    await captureScreenshots(375, 'mobile');
  } catch (err) {
    console.error(err);
  } finally {
    await browser.close();
  }
  console.log("Before screenshots captured!");
})();
