import { chromium, devices } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  
  // Desktop
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 720 }
  });
  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto('http://localhost:5173/');
  
  // Wait for initial hero animation
  await desktopPage.waitForTimeout(1000);
  
  // Scroll down to trigger intersection observers so everything is visible
  // We'll scroll in increments to let animations run
  for (let i = 0; i < 5; i++) {
    await desktopPage.mouse.wheel(0, 800);
    await desktopPage.waitForTimeout(800); // wait for 700ms duration
  }
  
  // Take full page desktop screenshot
  await desktopPage.screenshot({ path: '/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/landing_desktop_full.png', fullPage: true });

  // Mobile
  const mobileContext = await browser.newContext(devices['iPhone 12']); // 390x844 (close to 375px)
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto('http://localhost:5173/');
  
  await mobilePage.waitForTimeout(1000);
  
  for (let i = 0; i < 10; i++) {
    await mobilePage.mouse.wheel(0, 800);
    await mobilePage.waitForTimeout(800);
  }
  
  await mobilePage.screenshot({ path: '/home/anmol/.gemini/antigravity-ide/brain/0b805e21-d846-4aa2-b55a-798d78a2a02e/scratch/landing_mobile_full.png', fullPage: true });

  await browser.close();
  console.log("Screenshots captured!");
})();
