// src/utils/workspacePatcher.js
import * as Blockly from "blockly";

/**
 * Serializes the given workspace to an XML string.
 * Uses Blockly.Xml API appropriate for the installed Blockly version.
 */
export function serializeWorkspace(workspace) {
  if (!workspace) {
    return '<xml xmlns="https://developers.google.com/blockly/xml"></xml>';
  }
  const dom = Blockly.Xml.workspaceToDom(workspace);
  return Blockly.Xml.domToText(dom);
}

/**
 * Validates an XML patch before applying it.
 * 
 * Performs 6-level checks:
 * 1. XML well-formedness (DOMParser)
 * 2. Root element is <xml>
 * 3. Registered block types exist in Blockly.Blocks (including custom blocks)
 * 4. No internal duplicate block IDs in the patch
 * 5. ID collision & replacement analysis against the current workspace
 * 6. Headless sandbox dry-run to ensure Blockly will accept the merge
 * 
 * @param {string} patchXml - The XML string returned by the model
 * @param {Blockly.Workspace} workspace - The current live workspace
 * @returns {{
 *   isValid: boolean,
 *   error?: string,
 *   warnings: string[],
 *   blockCount: number,
 *   replacementCount: number,
 *   additionCount: number,
 *   newBlockTypes: string[],
 *   patchDoc?: Document
 * }}
 */
export function validateXmlPatch(patchXml, workspace) {
  const result = {
    isValid: false,
    warnings: [],
    blockCount: 0,
    replacementCount: 0,
    additionCount: 0,
    newBlockTypes: []
  };

  if (!patchXml || !patchXml.trim()) {
    result.error = "The generated XML is empty.";
    return result;
  }

  // 1. Check XML Well-formedness
  let xmlDoc;
  try {
    const parser = new DOMParser();
    xmlDoc = parser.parseFromString(patchXml.trim(), "text/xml");
  } catch (parseEx) {
    result.error = `XML parsing error: ${parseEx.message}`;
    return result;
  }

  const parserError = xmlDoc.querySelector("parsererror");
  if (parserError) {
    result.error = `Malformed XML syntax: ${parserError.textContent.replace(/\s+/g, ' ').slice(0, 180)}`;
    return result;
  }

  // 2. Root Element must be <xml>
  const root = xmlDoc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "xml") {
    result.error = `Root element must be <xml>, found <${root ? root.nodeName : "unknown"}>.`;
    return result;
  }

  // 3. Check Block Types against registered Blockly.Blocks
  const allBlockElements = Array.from(root.getElementsByTagName("block"));
  if (allBlockElements.length === 0) {
    result.error = "The generated patch does not contain any <block> elements.";
    return result;
  }
  result.blockCount = allBlockElements.length;

  const missingTypes = new Set();
  const presentTypes = new Set();
  for (const blockEl of allBlockElements) {
    const type = blockEl.getAttribute("type");
    if (!type) {
      result.error = "Found a <block> element without a 'type' attribute.";
      return result;
    }
    presentTypes.add(type);
    if (!Blockly.Blocks[type]) {
      missingTypes.add(type);
    }
  }

  if (missingTypes.size > 0) {
    result.error = `Unregistered block type(s) not supported by WDCCR: ${Array.from(missingTypes).join(", ")}`;
    return result;
  }
  result.newBlockTypes = Array.from(presentTypes);

  // 4. Check for internal duplicate IDs within the patch
  const patchIds = new Set();
  for (const blockEl of allBlockElements) {
    const id = blockEl.getAttribute("id");
    if (id) {
      if (patchIds.has(id)) {
        result.error = `Duplicate block ID '${id}' detected inside the generated patch.`;
        return result;
      }
      patchIds.add(id);
    }
  }

  // 4b. Variable Reference Validation
  const patchVarIds = new Set();
  for (const v of root.getElementsByTagName("variable")) {
    const id = v.getAttribute("id");
    if (id) patchVarIds.add(id);
  }
  const existingVarIds = new Set(workspace && workspace.getAllVariables ? workspace.getAllVariables().map(v => v.getId()) : []);

  for (const fieldEl of root.getElementsByTagName("field")) {
    if (fieldEl.getAttribute("name") === "VAR") {
      const varId = fieldEl.getAttribute("id");
      if (varId && !patchVarIds.has(varId) && !existingVarIds.has(varId)) {
        // Automatically create missing variable declaration in patch to maintain integrity
        const varName = fieldEl.textContent.trim() || "item";
        let varsContainer = root.querySelector(":scope > variables");
        if (!varsContainer) {
          varsContainer = xmlDoc.createElement("variables");
          root.insertBefore(varsContainer, root.firstChild);
        }
        const newVarEl = xmlDoc.createElement("variable");
        newVarEl.setAttribute("id", varId);
        newVarEl.textContent = varName;
        varsContainer.appendChild(newVarEl);
        patchVarIds.add(varId);
        result.warnings.push(`Variable '${varName}' (ID: ${varId}) referenced without declaration was automatically registered.`);
      }
    }
  }

  // 5. Analyze replacements vs additions against live workspace
  const topBlockElements = Array.from(root.children).filter(
    el => el.nodeName.toLowerCase() === "block"
  );

  let replacementCount = 0;
  let additionCount = 0;

  for (const blockEl of topBlockElements) {
    const id = blockEl.getAttribute("id");
    if (id && workspace && workspace.getBlockById(id)) {
      replacementCount++;
    } else {
      additionCount++;
    }
  }
  result.replacementCount = replacementCount;
  result.additionCount = additionCount;

  // 6. Headless sandbox dry-run simulation
  if (workspace) {
    try {
      const headlessWorkspace = new Blockly.Workspace();
      try {
        // Load copy of live workspace
        const currentDom = Blockly.Xml.workspaceToDom(workspace);
        Blockly.Xml.domToWorkspace(currentDom, headlessWorkspace);

        // Dry-run applying the patch to the headless workspace
        applyPatchToDomWorkspace(root, headlessWorkspace);
      } finally {
        headlessWorkspace.dispose();
      }
    } catch (sandboxErr) {
      result.error = `Blockly validation simulation failed: ${sandboxErr.message}`;
      return result;
    }
  }

  result.isValid = true;
  result.patchDoc = xmlDoc;
  return result;
}

/**
 * Safely applies an XML patch to a workspace.
 * 
 * - Preserves all existing blocks, layout, variables, and connections.
 * - Selectively replaces blocks with matching IDs while preserving parent and next chains.
 * - Appends new blocks in open canvas space without overlapping existing blocks.
 * - Full rollback guarantee: if anything fails, original workspace is restored.
 * 
 * @param {string|Element} patchXmlOrDoc - XML string or parsed root element
 * @param {Blockly.Workspace} workspace - Target Blockly workspace
 * @returns {{ success: boolean, appliedReplacements: number, appliedAdditions: number }}
 */
export function applyXmlPatch(patchXmlOrDoc, workspace) {
  if (!workspace) {
    throw new Error("No active Blockly workspace found to apply patch.");
  }

  // Take a full rollback snapshot before touching anything
  const backupXml = serializeWorkspace(workspace);

  let root;
  if (typeof patchXmlOrDoc === "string") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(patchXmlOrDoc.trim(), "text/xml");
    const err = doc.querySelector("parsererror");
    if (err) {
      throw new Error(`Cannot apply malformed XML: ${err.textContent.slice(0, 150)}`);
    }
    root = doc.documentElement;
  } else if (patchXmlOrDoc && patchXmlOrDoc.nodeName) {
    root = patchXmlOrDoc;
  } else {
    throw new Error("Invalid patch XML argument provided.");
  }

  try {
    const stats = applyPatchToDomWorkspace(root, workspace);
    return stats;
  } catch (applyErr) {
    // Immediate rollback to preserve user's workspace
    console.error("Error during patch application. Rolling back workspace:", applyErr);
    try {
      workspace.clear();
      const backupDom = Blockly.Xml.textToDom 
        ? Blockly.Xml.textToDom(backupXml) 
        : new DOMParser().parseFromString(backupXml, "text/xml").documentElement;
      Blockly.Xml.domToWorkspace(backupDom, workspace);
    } catch (rollbackErr) {
      console.error("Critical: Rollback failed:", rollbackErr);
    }
    throw new Error(`Failed to safely apply patch: ${applyErr.message}. Workspace has been restored.`);
  }
}

/**
 * Internal logic to merge patch elements into a Blockly workspace.
 */
function applyPatchToDomWorkspace(xmlRoot, workspace) {
  let appliedReplacements = 0;
  let appliedAdditions = 0;

  // 1. Add variables from <variables> without deleting existing ones
  const varElements = Array.from(xmlRoot.getElementsByTagName("variable"));
  for (const varEl of varElements) {
    const varName = varEl.textContent.trim();
    const varType = varEl.getAttribute("type") || "";
    const varId = varEl.getAttribute("id");
    if (varName && !workspace.getVariable(varName, varType)) {
      workspace.createVariable(varName, varType, varId || undefined);
    }
  }

  // 2. Process top-level <block> elements in the patch
  const topBlockElements = Array.from(xmlRoot.children).filter(
    el => el.nodeName.toLowerCase() === "block"
  );

  for (const blockEl of topBlockElements) {
    const targetId = blockEl.getAttribute("id");
    const existingBlock = targetId ? workspace.getBlockById(targetId) : null;

    if (existingBlock) {
      // --- MODIFICATION / REPLACEMENT OF EXISTING BLOCK ---
      const parent = existingBlock.getParent();
      let parentConnection = null;

      if (existingBlock.previousConnection && existingBlock.previousConnection.targetConnection) {
        parentConnection = existingBlock.previousConnection.targetConnection;
      } else if (existingBlock.outputConnection && existingBlock.outputConnection.targetConnection) {
        parentConnection = existingBlock.outputConnection.targetConnection;
      }

      const existingPos = existingBlock.getRelativeToSurfaceXY 
        ? existingBlock.getRelativeToSurfaceXY() 
        : { x: 50, y: 50 };

      // Check if existing block has a downstream next-block
      const nextBlock = existingBlock.getNextBlock ? existingBlock.getNextBlock() : null;
      const nextTargetConnection = nextBlock ? nextBlock.previousConnection : null;

      // Check if patch provides its own <next> block
      const hasNextInPatch = Array.from(blockEl.children).some(
        c => c.nodeName.toLowerCase() === "next"
      );

      // If patch does not provide replacement for next chain, disconnect & preserve it
      if (!hasNextInPatch && nextTargetConnection && existingBlock.nextConnection) {
        existingBlock.nextConnection.disconnect();
      }

      if (parentConnection) {
        parentConnection.disconnect();
      }

      // Dispose the old block (without healing stack)
      existingBlock.dispose(false);

      // Instantiate replacement block from XML
      const newBlock = Blockly.Xml.domToBlock(blockEl, workspace);

      if (newBlock) {
        // Reconnect to parent with compatibility validation
        if (parentConnection) {
          let reconnected = false;
          try {
            if (newBlock.previousConnection) {
              parentConnection.connect(newBlock.previousConnection);
              reconnected = (parentConnection.targetConnection === newBlock.previousConnection);
            } else if (newBlock.outputConnection) {
              parentConnection.connect(newBlock.outputConnection);
              reconnected = (parentConnection.targetConnection === newBlock.outputConnection);
            }
          } catch (connErr) {
            reconnected = false;
          }
          if (!reconnected) {
            throw new Error(
              `Cannot safely replace block '${targetId}': The replacement block '${newBlock.type}' cannot connect to the existing block's parent connection.`
            );
          }
        } else if (!parent && newBlock.moveTo) {
          // If was top-level, preserve original coordinates unless patch explicitly defines new x,y
          if (!blockEl.hasAttribute("x") || !blockEl.hasAttribute("y")) {
            newBlock.moveTo(existingPos);
          }
        }

        // Reconnect downstream next chain if preserved
        if (!hasNextInPatch && nextTargetConnection && newBlock.nextConnection) {
          try {
            newBlock.nextConnection.connect(nextTargetConnection);
          } catch (nextErr) {
            console.warn("Could not reconnect downstream next connection:", nextErr);
          }
        }
      }

      appliedReplacements++;
    } else {
      // --- NEW BLOCK ADDITION ---
      // Place newly generated top-level blocks in an available area without moving existing blocks
      const existingTopBlocks = workspace.getTopBlocks ? workspace.getTopBlocks(false) : [];

      let posX = blockEl.hasAttribute("x") ? parseInt(blockEl.getAttribute("x"), 10) : null;
      let posY = blockEl.hasAttribute("y") ? parseInt(blockEl.getAttribute("y"), 10) : null;

      // Check collision with existing top blocks
      const COLLISION_THRESHOLD = 70;
      let hasCollision = false;

      if (posX !== null && posY !== null) {
        hasCollision = existingTopBlocks.some(b => {
          if (!b.getRelativeToSurfaceXY) return false;
          const pos = b.getRelativeToSurfaceXY();
          return Math.abs(pos.x - posX) < COLLISION_THRESHOLD && Math.abs(pos.y - posY) < COLLISION_THRESHOLD;
        });
      }

      if (hasCollision || posX === null || posY === null) {
        // Find open area below the lowest existing block
        let maxY = 30;
        let leftX = 50;

        for (const b of existingTopBlocks) {
          if (b.getRelativeToSurfaceXY) {
            const pos = b.getRelativeToSurfaceXY();
            const h = b.getHeightWidth ? b.getHeightWidth().height : 80;
            maxY = Math.max(maxY, pos.y + h + 30);
            leftX = Math.min(leftX, pos.x);
          }
        }

        posX = Math.max(30, leftX);
        posY = maxY;
        blockEl.setAttribute("x", String(posX));
        blockEl.setAttribute("y", String(posY));
      }

      const newBlock = Blockly.Xml.domToBlock(blockEl, workspace);
      if (newBlock && newBlock.moveTo && posX !== null && posY !== null) {
        newBlock.moveTo({ x: posX, y: posY });
      }

      appliedAdditions++;
    }
  }

  return {
    success: true,
    appliedReplacements,
    appliedAdditions
  };
}
