---
name: documents-units-transactions
description: Work safely with Inventor documents, database units, updates, save state, and transactions.
license: Apache-2.0
---

# Documents, Units, Updates, and Transactions

## Check document type before casting

~~~csharp
var doc = app.ActiveDocument;
if (doc is null || doc.DocumentType != DocumentTypeEnum.kPartDocumentObject)
{
    throw new InvalidOperationException("A part document must be active.");
}

var part = (PartDocument)doc;
~~~

Use the same pattern for AssemblyDocument and DrawingDocument. Do not assume ActiveDocument is non-null or of the expected type.

## Database units

Inventor API database units are independent of the user's display units.

Important database units:
- length: centimeter;
- angle: radian;
- mass: kilogram.

A raw numeric length of 100 means 100 cm, not 100 mm.

Use UnitsOfMeasure at API boundaries:

~~~csharp
static double MillimetersToDatabase(Document doc, double millimeters)
{
    return doc.UnitsOfMeasure.ConvertUnits(
        millimeters,
        UnitsTypeEnum.kMillimeterLengthUnits,
        UnitsTypeEnum.kDatabaseLengthUnits);
}
~~~

Use UnitsOfMeasure to evaluate user-entered expressions instead of manually stripping unit text.

## Transient objects

Use Application.TransientGeometry and Application.TransientObjects for temporary API values.

~~~csharp
var tg = app.TransientGeometry;
Point2d p2 = tg.CreatePoint2d(1.0, 2.0);
Point p3 = tg.CreatePoint(0.0, 0.0, 0.0);
Matrix transform = tg.CreateMatrix();

ObjectCollection objects = app.TransientObjects.CreateObjectCollection();
~~~

Coordinates still use database units.

## Transactions

Use an Inventor transaction around one logical mutation:

~~~csharp
Inventor.Transaction? transaction = null;

try
{
    transaction = app.TransactionManager.StartTransaction(doc, "Create feature");
    // Perform related Inventor mutations and validate before commit.
    if (!doc.Update2(false))
        throw new InvalidOperationException("Inventor update failed.");
    transaction.End();
    transaction = null; // No abort after a successful commit.
}
catch
{
    // Abort only the still-current transaction owned by this command;
    // if abort also fails, log it without losing the original exception.
    try
    {
        if (transaction != null)
        {
            var current = app.TransactionManager.CurrentTransaction;
            if (current != null && current.Id == transaction.Id)
                transaction.Abort();
            else
                System.Diagnostics.Trace.TraceError("Owned transaction is no longer current; rollback not confirmed.");
        }
    }
    catch (Exception rollbackError)
    {
        System.Diagnostics.Trace.TraceError(rollbackError.ToString());
    }
    throw;
}
~~~

Do not create one transaction per sketch segment, dimension, or annotation in a batch. Do not hold a transaction across await, modal input, save/export, or unrelated batch operations. Autodesk Abort fails when the transaction is no longer current; avoid nested or foreign transactions and verify rollback status.

## Update strategy

Build inputs first, mutate in batches, and update at meaningful boundaries.

Avoid:
- Update after every sketch line;
- recalculating physical properties after every feature;
- rebuilding a drawing after every dimension;
- opening and closing the same document repeatedly in one command.

## Save strategy

Low-level geometry helpers should not save documents implicitly. Saving belongs to the command/workflow layer.

When saving:
- validate the path;
- use System.IO.Path and System.IO.File explicitly;
- never silently overwrite user data;
- preserve the distinction between inspect, modify, and modify-and-save commands.

## Acceptance check and references

Use a scratch document or copy; do not claim a live Inventor pass without running the target release. On a scratch part, convert 100 mm to 10 database cm and 90 degrees to pi/2 radians. Create a feature and deliberately throw before commit; verify feature count and undo state return to baseline, with no implicit save.

Autodesk API reference (2026; verify the installed release): [UnitsOfMeasure.ConvertUnits](https://help.autodesk.com/cloudhelp/2026/ENU/Inventor-API/files/UnitsOfMeasure_ConvertUnits.htm), [Document.Update2](https://help.autodesk.com/cloudhelp/2026/ENU/Inventor-API/files/Document_Update2.htm), [Transaction.Abort](https://help.autodesk.com/cloudhelp/2026/ENU/Inventor-API/files/Transaction_Abort.htm). Related skill in the [full collection](https://github.com/zly258/inventor-dev-skills): [performance-reliability](../performance-reliability/SKILL.md).
