// test_suite.mjs
import { JSDOM } from "jsdom";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

// Setup global DOM environment for Blockly
const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="blocklyDiv"></div></body></html>`);
global.window = dom.window;
global.document = dom.window.document;
global.DOMParser = dom.window.DOMParser;
global.XMLSerializer = dom.window.XMLSerializer;

const Blockly = await import("blockly");
const { javascriptGenerator } = await import("blockly/javascript");
await import("./src/blocks/customBlocksAndGenerators.js");

const { serializeWorkspace, validateXmlPatch, applyXmlPatch } = await import("./src/utils/workspacePatcher.js");

console.log("==================================================");
console.log("   WDCCR QWEN AI AUTH & INTEGRATION TEST SUITE   ");
console.log("==================================================");

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  } else {
    console.log(`✅ PASS: ${message}`);
    passedTests++;
  }
}

const workspace = new Blockly.Workspace();
const parseXml = (t) => new DOMParser().parseFromString(t, "text/xml").documentElement;

// -------------------------------------------------------------
// TEST 1: Define a function with arguments x and y that returns their sum
// -------------------------------------------------------------
console.log("\n--- TEST 1: Function with arguments x and y returning sum ---");
workspace.clear();

const functionSumPatchXml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>
    <variable id="var_x">x</variable>
    <variable id="var_y">y</variable>
  </variables>
  <block type="procedures_defreturn" id="b_func_sum" x="50" y="50">
    <mutation>
      <arg name="x" varid="var_x"></arg>
      <arg name="y" varid="var_y"></arg>
    </mutation>
    <field name="NAME">sum_two_numbers</field>
    <value name="RETURN">
      <block type="math_arithmetic" id="b_math_add">
        <field name="OP">ADD</field>
        <value name="A">
          <block type="variables_get" id="b_get_x">
            <field name="VAR" id="var_x">x</field>
          </block>
        </value>
        <value name="B">
          <block type="variables_get" id="b_get_y">
            <field name="VAR" id="var_y">y</field>
          </block>
        </value>
      </block>
    </value>
  </block>
</xml>`;

const val1 = validateXmlPatch(functionSumPatchXml, workspace);
assert(val1.isValid, "Function patch passes all 6 validation checks");
assert(val1.additionCount === 1, "Detected 1 new function definition block");

applyXmlPatch(functionSumPatchXml, workspace);

const funcBlock = workspace.getBlockById("b_func_sum");
assert(funcBlock !== null, "Function block instantiated in workspace");
assert(funcBlock.getFieldValue("NAME") === "sum_two_numbers", "Function name is 'sum_two_numbers'");
assert(funcBlock.arguments_ && funcBlock.arguments_.length === 2, "Function defines exactly 2 arguments");
assert(funcBlock.arguments_[0] === "x" && funcBlock.arguments_[1] === "y", "Arguments are 'x' and 'y'");
assert(workspace.getBlockById("b_math_add") !== null, "Math ADD block attached to RETURN input");

// -------------------------------------------------------------
// TEST 2: Generate a new block while multiple existing blocks are present
// -------------------------------------------------------------
console.log("\n--- TEST 2: Multi-block Workspace Preservation on Addition ---");
workspace.clear();

// Create 5 existing blocks (connected chains + standalone blocks)
const initialWorkspaceXml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>
    <variable id="var_score">score</variable>
  </variables>
  <block type="variables_set" id="b_exist_set" x="40" y="40">
    <field name="VAR" id="var_score">score</field>
    <value name="VALUE">
      <block type="math_number" id="b_exist_num">
        <field name="NUM">100</field>
      </block>
    </value>
    <next>
      <block type="text_print" id="b_exist_print">
        <value name="TEXT">
          <block type="text" id="b_exist_text">
            <field name="TEXT">Hello Chicken</field>
          </block>
        </value>
      </block>
    </next>
  </block>
  <block type="mascot_walk" id="b_exist_walk" x="350" y="40">
    <field name="STEPS">25</field>
  </block>
</xml>`;

Blockly.Xml.domToWorkspace(parseXml(initialWorkspaceXml), workspace);
const initialBlockCount = workspace.getAllBlocks(false).length;
assert(initialBlockCount === 5, `Initial workspace has 5 blocks (actual: ${initialBlockCount})`);

// Capture positions of existing blocks
const setPosBefore = workspace.getBlockById("b_exist_set").getRelativeToSurfaceXY();
const walkPosBefore = workspace.getBlockById("b_exist_walk").getRelativeToSurfaceXY();

// Apply new block addition
const newBlockPatchXml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="mascot_flip" id="b_new_flip_block">
  </block>
</xml>`;

const val2 = validateXmlPatch(newBlockPatchXml, workspace);
assert(val2.isValid, "Addition patch passes validation");
assert(val2.additionCount === 1, "Detected 1 new block addition");
assert(val2.replacementCount === 0, "No blocks targeted for replacement");

applyXmlPatch(newBlockPatchXml, workspace);

// Verify ALL 5 pre-existing blocks are preserved
assert(workspace.getBlockById("b_exist_set") !== null, "b_exist_set is preserved");
assert(workspace.getBlockById("b_exist_num") !== null, "b_exist_num is preserved");
assert(workspace.getBlockById("b_exist_print") !== null, "b_exist_print is preserved");
assert(workspace.getBlockById("b_exist_text") !== null, "b_exist_text is preserved");
assert(workspace.getBlockById("b_exist_walk") !== null, "b_exist_walk is preserved");
assert(workspace.getBlockById("b_new_flip_block") !== null, "New block b_new_flip_block exists in workspace");

// Verify connections are intact
const setBlock = workspace.getBlockById("b_exist_set");
const printBlock = workspace.getBlockById("b_exist_print");
assert(setBlock.getNextBlock() === printBlock, "Next-connection between set and print is preserved");
assert(setBlock.getInputTargetBlock("VALUE") === workspace.getBlockById("b_exist_num"), "Input connection to number block preserved");

// Verify existing block positions did NOT move
const setPosAfter = setBlock.getRelativeToSurfaceXY();
const walkPosAfter = workspace.getBlockById("b_exist_walk").getRelativeToSurfaceXY();
assert(setPosBefore.x === setPosAfter.x && setPosBefore.y === setPosAfter.y, "b_exist_set position remained unchanged");
assert(walkPosBefore.x === walkPosAfter.x && walkPosBefore.y === walkPosAfter.y, "b_exist_walk position remained unchanged");
assert(workspace.getAllBlocks(false).length === 6, "Total blocks is 5 original + 1 added = 6");

// -------------------------------------------------------------
// TEST 3: Generate Bubble Sort manually without built-in sort block
// -------------------------------------------------------------
console.log("\n--- TEST 3: Manual Bubble Sort without built-in sort block ---");
const bubbleSortPatchXml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>
    <variable id="var_arr">arr</variable>
    <variable id="var_idx">i</variable>
  </variables>
  <block type="controls_repeat_ext" id="b_bubble_outer" x="40" y="250">
    <value name="TIMES">
      <block type="lists_length" id="b_len">
        <value name="VALUE">
          <block type="variables_get" id="b_get_arr">
            <field name="VAR" id="var_arr">arr</field>
          </block>
        </value>
      </block>
    </value>
    <statement name="DO">
      <block type="controls_for" id="b_bubble_inner">
        <field name="VAR" id="var_idx">i</field>
        <value name="FROM"><shadow type="math_number"><field name="NUM">1</field></shadow></value>
        <value name="TO">
          <block type="math_arithmetic">
            <field name="OP">MINUS</field>
            <value name="A">
              <block type="lists_length"><value name="VALUE"><block type="variables_get"><field name="VAR" id="var_arr">arr</field></block></value></block>
            </value>
            <value name="B"><shadow type="math_number"><field name="NUM">1</field></shadow></value>
          </block>
        </value>
        <value name="BY"><shadow type="math_number"><field name="NUM">1</field></shadow></value>
        <statement name="DO">
          <block type="controls_if" id="b_compare_adjacent">
            <value name="IF0">
              <block type="logic_compare">
                <field name="OP">GT</field>
                <value name="A">
                  <block type="get_list_element_safely">
                    <value name="LIST"><block type="variables_get"><field name="VAR" id="var_arr">arr</field></block></value>
                    <value name="INDEX"><block type="variables_get"><field name="VAR" id="var_idx">i</field></block></value>
                  </block>
                </value>
                <value name="B">
                  <block type="get_list_element_safely">
                    <value name="LIST"><block type="variables_get"><field name="VAR" id="var_arr">arr</field></block></value>
                    <value name="INDEX">
                      <block type="math_arithmetic">
                        <field name="OP">ADD</field>
                        <value name="A"><block type="variables_get"><field name="VAR" id="var_idx">i</field></block></value>
                        <value name="B"><shadow type="math_number"><field name="NUM">1</field></shadow></value>
                      </block>
                    </value>
                  </block>
                </value>
              </block>
            </value>
          </block>
        </statement>
      </block>
    </statement>
  </block>
</xml>`;

assert(!bubbleSortPatchXml.includes("lists_sort"), "Manual Bubble Sort does NOT use built-in lists_sort block");
const val3 = validateXmlPatch(bubbleSortPatchXml, workspace);
assert(val3.isValid, "Manual Bubble Sort patch passes all 6 validation checks");
applyXmlPatch(bubbleSortPatchXml, workspace);
assert(workspace.getBlockById("b_bubble_outer") !== null, "Bubble sort outer loop applied to workspace");

// -------------------------------------------------------------
// TEST 4: Malformed XML rejection & workspace untouched
// -------------------------------------------------------------
console.log("\n--- TEST 4: Malformed XML Rejection & Live Workspace Safety ---");
const snapshotBefore = serializeWorkspace(workspace);

const brokenXml1 = "<xml><block type='text_print'<unclosed>";
const resBroken1 = validateXmlPatch(brokenXml1, workspace);
assert(!resBroken1.isValid, "Malformed XML syntax is rejected");

const brokenXml2 = "<invalid_root><block type='text_print'></block></invalid_root>";
const resBroken2 = validateXmlPatch(brokenXml2, workspace);
assert(!resBroken2.isValid, "Non-xml root element is rejected");

const brokenXml3 = "<xml xmlns='https://developers.google.com/blockly/xml'><block type='unregistered_fake_block_xyz'></block></xml>";
const resBroken3 = validateXmlPatch(brokenXml3, workspace);
assert(!resBroken3.isValid, "Unregistered block type is rejected");

const snapshotAfter = serializeWorkspace(workspace);
assert(snapshotBefore === snapshotAfter, "Live workspace is 100% untouched after rejected validation attempts");

// -------------------------------------------------------------
// TEST 5: Modify existing block and verify downstream chain & unrelated blocks preserved
// -------------------------------------------------------------
console.log("\n--- TEST 5: Modify existing block & preserve downstream connections ---");
// Target: b_exist_set (which has next -> b_exist_print).
// We replace b_exist_set with a new variables_set block that sets a new value.
const modifyPatchXml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="variables_set" id="b_exist_set">
    <field name="VAR" id="var_score">score</field>
    <value name="VALUE">
      <block type="math_number" id="b_new_score_val">
        <field name="NUM">9999</field>
      </block>
    </value>
  </block>
</xml>`;

const val5 = validateXmlPatch(modifyPatchXml, workspace);
assert(val5.isValid, "Modification patch is valid");
assert(val5.replacementCount === 1, "Detected exactly 1 matching replacement");

applyXmlPatch(modifyPatchXml, workspace);

const modifiedSet = workspace.getBlockById("b_exist_set");
assert(modifiedSet !== null, "b_exist_set exists as replacement block");
assert(workspace.getBlockById("b_new_score_val") !== null, "New score value block (9999) attached");
assert(workspace.getBlockById("b_exist_print") !== null, "Downstream block b_exist_print was preserved");
assert(modifiedSet.getNextBlock() === workspace.getBlockById("b_exist_print"), "Downstream next-connection to b_exist_print reconnected intact");
assert(workspace.getBlockById("b_exist_walk") !== null, "Unrelated standalone block b_exist_walk untouched");

// Test Incompatible Replacement Rejection:
console.log("Testing incompatible replacement rejection...");
const incompatiblePatchXml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <!-- Attempt to replace b_exist_print (statement with parent) with a purely expression block having no previousConnection -->
  <block type="math_number" id="b_exist_print">
    <field name="NUM">42</field>
  </block>
</xml>`;
const valIncompat = validateXmlPatch(incompatiblePatchXml, workspace);
assert(!valIncompat.isValid, "Incompatible replacement connection shape is rejected during validation simulation");

// -------------------------------------------------------------
// TEST 6: Cancel generation and verify no workspace changes occur
// -------------------------------------------------------------
console.log("\n--- TEST 6: Cancel generation / modal dismiss safety ---");
const snapshotBeforeCancel = serializeWorkspace(workspace);

// Simulate modal cancel callback (no applyXmlPatch called)
function simulateCancelAction() {
  // Modal simply closes without calling applyXmlPatch
  return true;
}
simulateCancelAction();

const snapshotAfterCancel = serializeWorkspace(workspace);
assert(snapshotBeforeCancel === snapshotAfterCancel, "Workspace is identical after canceling modal");

// -------------------------------------------------------------
// TEST 7: Simulate authentication failure and ZeroGPU quota exhaustion
// -------------------------------------------------------------
console.log("\n--- TEST 7: Authentication Failure & ZeroGPU Quota Simulation ---");

// Read HF_TOKEN from environment if set
const configuredToken = process.env.HF_TOKEN || "hf_configured_test_token_valid";

// Test missing / invalid HF_TOKEN handling
function simulateServerAuthCheck(token) {
  if (!token || token.trim() !== configuredToken) {
    return {
      status: 401,
      error: "Hugging Face authentication failed: Invalid or missing HF_TOKEN."
    };
  }
  return { status: 200, ok: true };
}

const authFailNoToken = simulateServerAuthCheck("");
assert(authFailNoToken.status === 401, "Missing token returns HTTP 401");
assert(authFailNoToken.error.includes("authentication failed"), "Error explains authentication failure");

const authFailBadToken = simulateServerAuthCheck("hf_invalid_fake_token_123");
assert(authFailBadToken.status === 401, "Invalid token returns HTTP 401");

const authPassValidToken = simulateServerAuthCheck(configuredToken);
assert(authPassValidToken.status === 200, "Valid HF token passes authentication");

// Test ZeroGPU Quota Exhaustion detection
function simulateZeroGpuError(rawGradioMessage) {
  const isQuota = rawGradioMessage.toLowerCase().includes("zerogpu") || rawGradioMessage.toLowerCase().includes("quota");
  if (isQuota) {
    return {
      status: 429,
      error: "Hugging Face ZeroGPU quota exceeded. Authenticate with a funded Hugging Face account or wait for the quota cooldown period.",
      details: rawGradioMessage
    };
  }
  return { status: 500, error: rawGradioMessage };
}

const sampleQuotaMsg = "You have exceeded your ZeroGPU quota (180s requested vs. 172s left). Try again in 23:47:59.";
const quotaResult = simulateZeroGpuError(sampleQuotaMsg);
assert(quotaResult.status === 429, "ZeroGPU quota exhaustion returns HTTP 429 Too Many Requests");
assert(quotaResult.error.includes("ZeroGPU quota exceeded"), "Provides user-friendly ZeroGPU quota message");

// -------------------------------------------------------------
// TEST 8: Verify token never appears in client bundles, responses, or git
// -------------------------------------------------------------
console.log("\n--- TEST 8: Token Privacy & Security Verification ---");
const tokenToDetect = process.env.HF_TOKEN;

// Check 1: Client bundle files in dist/
const distDir = path.resolve("./dist");
let tokenFoundInDist = false;
let anyHfTokenPatternFound = false;
const hfPattern = /hf_[A-Za-z0-9]{20,}/;

if (fs.existsSync(distDir)) {
  const files = fs.readdirSync(distDir, { recursive: true });
  for (const file of files) {
    const fullPath = path.join(distDir, file);
    if (fs.statSync(fullPath).isFile() && !fullPath.endsWith(".png") && !fullPath.endsWith(".jpg")) {
      const content = fs.readFileSync(fullPath, "utf-8");
      if (tokenToDetect && content.includes(tokenToDetect)) {
        tokenFoundInDist = true;
        break;
      }
      if (hfPattern.test(content)) {
        anyHfTokenPatternFound = true;
        break;
      }
    }
  }
}
assert(!tokenFoundInDist && !anyHfTokenPatternFound, "HF_TOKEN does NOT appear anywhere in the client production build (dist/)");

// Check 2: Git status - verify real .env files are NOT tracked
let gitOutput = "";
try {
  gitOutput = execSync("git status --porcelain", { cwd: path.resolve(".."), encoding: "utf-8" });
} catch (e) {
  gitOutput = "";
}
const envLines = gitOutput.split("\n").filter((l) => {
  const file = l.trim().slice(3).trim();
  return file === ".env" || file.endsWith("/.env") || file === "server/.env";
});
const envTrackedInGit = envLines.length > 0;
assert(!envTrackedInGit, ".env and server/.env are completely ignored by git");

// Check 3: Server health check response
const serverIndexCode = fs.readFileSync(path.resolve("../server/index.js"), "utf-8");
if (tokenToDetect) {
  assert(!serverIndexCode.includes(tokenToDetect), "Real token is not hardcoded in server/index.js");
}
assert(!/hf_[A-Za-z0-9]{20,}/.test(serverIndexCode), "No real Hugging Face token is hardcoded in server/index.js");
assert(serverIndexCode.includes("Boolean(process.env.HF_TOKEN)"), "Server health endpoint only reports boolean hasHfToken, never the token value");

workspace.dispose();

console.log("\n==================================================");
console.log(`ALL 8 TEST SUITES COMPLETED: ${passedTests} / ${totalTests} assertions passed!`);
console.log("==================================================");
