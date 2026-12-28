# EC and ItemType

Use this reference for engineering properties. Prefer ItemType for simpler user-facing property workflows; use EC schema/instances when the task needs explicit ECSchema/ECClass/ECRelationship control.

## Concepts

- `ECSchema`: schema definition, like a database schema.
- `ECClass`: class/table definition.
- `ECProperty`: property/column definition.
- `ECInstance`: instance/row.
- `ECPropertyValue`: value/cell.
- `ItemTypeLibrary`: MicroStation user-facing library of ItemTypes.
- `ItemType`: simplified EC-backed property set.
- `CustomItemHost`: host wrapper for applying/removing ItemTypes on elements.

## ECSchema Shape

The course uses ECXML such as:

```xml
<ECSchema schemaName="ComplexSchema" nameSpacePrefix="ComplexSchema" version="1.0" xmlns="http://www.bentley.com/schemas/Bentley.ECXML.2.0">
  <ECClass typeName="Contact" isStruct="True" isDomainClass="False">
    <ECProperty propertyName="Name" typeName="string" />
    <ECProperty propertyName="Age" typeName="int" />
    <ECArrayProperty propertyName="PhoneNumber" typeName="string" />
  </ECClass>
  <ECClass typeName="ComplexClass" isDomainClass="True">
    <ECProperty propertyName="IntProperty" typeName="int" />
    <ECProperty propertyName="StringProperty" typeName="string" />
    <ECProperty propertyName="DoubleProperty" typeName="double" />
    <ECProperty propertyName="DateTimeProperty" typeName="dateTime" />
    <ECProperty propertyName="BooleanProperty" typeName="boolean" />
    <ECProperty propertyName="APoint2d" typeName="point2d" />
    <ECProperty propertyName="APoint3d" typeName="point3d" />
    <ECArrayProperty propertyName="SimpleArrayProperty" typeName="string" />
  </ECClass>
</ECSchema>
```

For complete EC schema import and EC instance examples, search `course-code-snippets.md` for `ImportSchemaOptions`, `DgnECManager.Manager.ImportSchema`, `CreateInstanceOnElement`, `CreateInstanceOnModel`, and `ECRelationship`.

## Create ItemType

```csharp
public static void CreateItemType(string unparsed)
{
    string itemLibName = "testLib";
    string itemTypeName = "testItemTypeName";

    DgnFile dgnFile = Session.Instance.GetActiveDgnFile();
    ItemTypeLibrary itemTypeLibrary = ItemTypeLibrary.FindByName(itemLibName, dgnFile);
    if (itemTypeLibrary == null)
    {
        itemTypeLibrary = ItemTypeLibrary.Create(itemLibName, dgnFile);
    }

    itemTypeLibrary.AddItemType(itemTypeName);
    ItemType itemType = itemTypeLibrary.GetItemTypeByName(itemTypeName);

    CustomProperty intProperty = itemType.AddProperty("IntProperty");
    intProperty.Type = CustomProperty.TypeKind.Integer;

    CustomProperty strProperty = itemType.AddProperty("StrProperty");
    strProperty.Type = CustomProperty.TypeKind.String;
    strProperty.DefaultValue = "test string";

    bool result = itemTypeLibrary.Write();
    if (result)
    {
        MessageBox.Show("Input ItemType Success");
    }
}
```

## Delete ItemType or Library

A library/type deletion can affect many elements and their engineering properties. The library name is user input, never a hard-coded course example. On a disposable DGN copy, identify the full DGN path and exact library/type, inspect dependent instances, preview the intended changes, display the effect, and obtain explicit confirmation. Cancel on stale identity, missing item, unverified dependencies or an uneditable file.

The following integration helper deliberately requires the caller to supply the confirmed DGN, actual name and an explicit approval callback after displaying that identity and checking dependencies. It is not a key-in handler. Do not pass constant-true callbacks; use SDK-supported stable file identity if reference identity cannot be established.

```csharp
public static bool RemoveApprovedItemType(
    DgnFile confirmedFile, string libraryName, string typeName,
    System.Func<DgnFile, string, string, bool> confirmExactTarget)
{
    if (confirmedFile == null || string.IsNullOrWhiteSpace(libraryName)
        || string.IsNullOrWhiteSpace(typeName) || confirmExactTarget == null
        || !object.ReferenceEquals(confirmedFile, Session.Instance.GetActiveDgnFile()))
        return false;
    var library = ItemTypeLibrary.FindByName(libraryName, confirmedFile);
    if (library == null || library.GetItemTypeByName(typeName) == null
        || !confirmExactTarget(confirmedFile, libraryName, typeName))
        return false;
    if (!object.ReferenceEquals(confirmedFile, Session.Instance.GetActiveDgnFile()))
        return false;
    library = ItemTypeLibrary.FindByName(libraryName, confirmedFile);
    var item = library == null ? null : library.GetItemTypeByName(typeName);
    return item != null && library.RemoveItemType(item) && library.Write();
}
```

For whole-library deletion, the verified mutation API is `library.Delete()` returning `SchemaDeleteStatus`. Do not expose it as a generic destructive command: perform the same identity, dependency, backup and confirmation checks, re-resolve the library in the approved file, then examine the returned status and re-query the library. A failed status must not be hidden or retried automatically.

## Attach ItemType to Element

Use `CustomItemHost` to apply an ItemType. Call `ScheduleChanges(element)` before writing/replacing the element.

```csharp
public static void AttachItemTypeToElem(string unparsed)
{
    string itemLibName = "testLib";
    string itemTypeName = "testItemTypeName";

    DgnModel dgnModel = Session.Instance.GetActiveDgnModel();
    DgnFile dgnFile = Session.Instance.GetActiveDgnFile();

    DPoint3d topCenter = new DPoint3d(0, 0, 100000);
    DPoint3d bottomCenter = DPoint3d.Zero;
    ConeElement cone = new ConeElement(
        dgnModel,
        null,
        50000,
        100000,
        topCenter,
        bottomCenter,
        DMatrix3d.Identity,
        true);

    ItemTypeLibrary itemTypeLibrary = ItemTypeLibrary.FindByName(itemLibName, dgnFile);
    if (itemTypeLibrary == null)
    {
        MessageBox.Show("Can't find ItemType Library");
        return;
    }

    ItemType itemType = itemTypeLibrary.GetItemTypeByName(itemTypeName);
    CustomItemHost host = new CustomItemHost(cone, true);
    IDgnECInstance item = host.ApplyCustomItem(itemType, true);

    item.SetValue("IntProperty", 123);
    item.SetValue("StrProperty", "CCCC");

    EditParameterDefinitions defs = EditParameterDefinitions.GetForModel(dgnModel);
    DgnECInstanceEnabler enabler = DgnECManager.Manager.ObtainInstanceEnabler(dgnFile, itemType.ECClass);
    if (enabler != null && enabler.SupportsCreateInstanceOnElement)
    {
        defs.SetDomainParameters(enabler.SharedWipInstance);
    }

    item.ScheduleChanges(cone);
    cone.AddToModel();
}
```

## Read ItemType on Element

Use the property internal name when reading via `GetPropertyValue`.

```csharp
public static void ReadItemTypeOnElem(string unparsed)
{
    string itemLibName = "testLib";
    string itemTypeName = "testItemTypeName";

    DgnFile dgnFile = Session.Instance.GetActiveDgnFile();
    DgnModel dgnModel = Session.Instance.GetActiveDgnModel();

    foreach (Element elem in dgnModel.GetGraphicElements())
    {
        CustomItemHost host = new CustomItemHost(elem, true);
        IDgnECInstance item = host.GetCustomItem(itemLibName, itemTypeName);
        if (item == null)
        {
            continue;
        }

        ItemTypeLibrary itemTypeLibrary = ItemTypeLibrary.FindByName(itemLibName, dgnFile);
        ItemType itemType = itemTypeLibrary.GetItemTypeByName(itemTypeName);
        CustomProperty property = itemType.GetPropertyByName("StrProperty");
        string internalName = property.InternalName;

        IECPropertyValue val = item.GetPropertyValue(internalName);
        MessageBox.Show(val != null ? val.StringValue : "val == null");
    }
}
```

## Detach ItemType

Do not walk every graphic element to detach a sample ItemType. Restrict to the explicitly approved, identified elements and actual library/type names. After the user sees the DGN/model, element IDs and affected properties and confirms, re-resolve each selected element in the same editing context. The native per-element mutation is:

```csharp
// confirmedElement is the verified selected target, not a model-wide loop.
var host = new CustomItemHost(confirmedElement, true);
IDgnECInstance item = host.GetCustomItem(approvedLibraryName, approvedTypeName);
if (item != null)
{
    item.ScheduleDelete(confirmedElement);
    confirmedElement.ReplaceInModel(originalElement);
}
```

This fragment is intentionally not a stand-alone command; the project supplies the confirmed element and original element reference, names, and cancellation/transaction handling. Check each affected instance after mutation.

## Change ItemType Value

```csharp
public static void ChangeItemTypeValueOnElem(string unparsed)
{
    string itemLibName = "testLib";
    string itemTypeName = "testItemTypeName";

    DgnFile dgnFile = Session.Instance.GetActiveDgnFile();
    DgnModel dgnModel = Session.Instance.GetActiveDgnModel();

    foreach (Element elem in dgnModel.GetGraphicElements())
    {
        Element newElem = elem;
        CustomItemHost host = new CustomItemHost(elem, true);
        IDgnECInstance item = host.GetCustomItem(itemLibName, itemTypeName);
        if (item == null)
        {
            continue;
        }

        ItemTypeLibrary itemTypeLibrary = ItemTypeLibrary.FindByName(itemLibName, dgnFile);
        ItemType itemType = itemTypeLibrary.GetItemTypeByName(itemTypeName);
        CustomProperty property = itemType.GetPropertyByName("StrProperty");
        string internalName = property.InternalName;

        IECPropertyValue val = item.GetPropertyValue(internalName);
        val.StringValue = "Changed string";

        item.ScheduleChanges(elem);
        newElem.ReplaceInModel(elem);
    }
}
```

## Add or Remove ItemType Property

```csharp
public static void AddItemTypeProperty(string unparsed)
{
    string itemLibName = "testLib";
    string itemTypeName = "testItemTypeName";

    DgnFile dgnFile = Session.Instance.GetActiveDgnFile();
    ItemTypeLibrary itemTypeLibrary = ItemTypeLibrary.FindByName(itemLibName, dgnFile);
    if (itemTypeLibrary == null)
    {
        MessageBox.Show("Find item type lib failure, please check");
        return;
    }

    ItemType itemType = itemTypeLibrary.GetItemTypeByName(itemTypeName);
    if (itemType == null)
    {
        MessageBox.Show("Find item type failure, please check");
        return;
    }

    CustomProperty doubleProperty = itemType.AddProperty("DoubleProperty");
    doubleProperty.Type = CustomProperty.TypeKind.Double;
    doubleProperty.DefaultValue = 0.01;

    bool result = itemTypeLibrary.Write();
    if (result)
    {
        MessageBox.Show("Add ItemType Property Success");
    }
}
```

Removal of a property definition is a schema change, not a local value edit. Resolve the user-selected library/type/property in the confirmed DGN and inspect dependent property values first. After a preview and explicit approval, re-resolve that exact property; only then call `itemType.RemoveProperty(property)` and `library.Write()`. Check the write result and re-query. No fixed example names, bulk deletion or automatic retries.

## Selection Set to EC Instance

The WinForms EC assignment example attaches an imported EC class to each selected element:

```csharp
IECClass ecClass = m_ecschema.GetClass(m_treeView_ECClass.SelectedNode.Text);
DgnECInstanceEnabler instanceEnabler = DgnECManager.Manager.ObtainInstanceEnabler(m_dgnFile, ecClass);

ElementAgenda agenda = new ElementAgenda();
SelectionSetManager.BuildAgenda(ref agenda);
for (uint i = 0; i < agenda.GetCount(); i++)
{
    IDgnECInstance instance = instanceEnabler.CreateInstanceOnElement(
        agenda.GetEntry(i),
        instanceEnabler.SharedWipInstance,
        false);

    instance.SetString("PropertyName", "PropertyValue");
    instance.ScheduleChanges(agenda.GetEntry(i));
}
```

Adapt property names and value types to the target `ECClass`; do not assume every property is a string.
