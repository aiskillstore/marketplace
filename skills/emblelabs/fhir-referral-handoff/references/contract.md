# Test contract

This is an Emble Labs acceptance exercise for an administrative workflow. The practice supplies a complete, fictional FHIR R4 Bundle of type collection, up to 1 MiB and 1,000 entries. Use one test environment. No live or real-world records.

Each entry has a unique resource type and logical ID. The full URL equals `https://example.org/fhir/` followed by the type, slash and ID. Use relative references within this collection. Require that every link used below resolves. Reject unsupported shapes before interpreting results.

- Patient and Organization serve as local identifiers.
- Each ServiceRequest is an active order with one Patient subject.
- Each Task focuses on one ServiceRequest. Its for reference identifies a Patient. An owner, if present, links to an Organization.
- Each Appointment is based on one ServiceRequest and has one Patient participant. Start and end are instants for a booked appointment.

The clinic expects one receiving team and one appointment per request at the test cutoff. This is a local rule. Split appointments, multi-team workflows, historical task sequences and completed visits require a different contract. A task marked ready may be sufficient elsewhere. Here the clinic asks for explicit acceptance. The check cannot establish export completeness, identity outside this bundle, access controls or clinical quality.

## Reference

[HL7 R4 task states](https://hl7.org/fhir/R4/codesystem-task-status.html) · [Task fields](https://hl7.org/fhir/R4/task-definitions.html#Task.focus) · [Appointment fields](https://hl7.org/fhir/R4/appointment-definitions.html#Appointment.basedOn)
