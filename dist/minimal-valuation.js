import { cre, Runner } from "@chainlink/cre-sdk";
async function handleEvent(runtime, event) {
    runtime.log("Event handled");
    return { success: true };
}
const initWorkflow = (configObj) => {
    return [
        cre.handler(configObj.triggers.collateralDepositEvents, handleEvent)
    ];
};
export async function main() {
    const runner = await Runner.newRunner({
        configParser: (c) => c,
    });
    await runner.run(initWorkflow);
}
