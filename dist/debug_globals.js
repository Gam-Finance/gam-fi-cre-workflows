import { cre, Runner } from "@chainlink/cre-sdk";
async function debugHandler(runtime, trigger) {
    try {
        runtime.log(`Testing globals...`);
        runtime.log(`TextEncoder defined: ${typeof TextEncoder !== 'undefined'}`);
        runtime.log(`TextDecoder defined: ${typeof TextDecoder !== 'undefined'}`);
        runtime.log(`Buffer defined: ${typeof Buffer !== 'undefined'}`);
        runtime.log(`process defined: ${typeof process !== 'undefined'}`);
    }
    catch (e) {
        runtime.log(`Error during global check: ${e}`);
    }
    return { success: true };
}
const initWorkflow = (configObj) => {
    // Simple cron trigger to run immediately in simulation
    const cronTrigger = new cre.capabilities.CronCapability().trigger({
        schedule: "0 * * * *"
    });
    return [
        cre.handler(cronTrigger, debugHandler)
    ];
};
export async function main() {
    const runner = await Runner.newRunner();
    await runner.run(initWorkflow);
}
