import { closePool } from "./pool";
import { resetDemoData } from "./seed";

resetDemoData()
  .then(async () => {
    console.log("Demo data reset cleanly.");
    await closePool();
  })
  .catch(async (err) => {
    console.error("Failed to reset demo data:", err);
    await closePool();
    process.exit(1);
  });
