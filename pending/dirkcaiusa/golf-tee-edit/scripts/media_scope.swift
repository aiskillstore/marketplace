import Foundation
import AVFoundation

// Roots come from the trusted CLI invocation, never from a footage/JSON file.
struct MediaScope {
    let arguments: [String]
    let work: URL
    let mediaRoots: [URL]

    init(_ raw: [String]) throws {
        var positional = [raw[0]], roots: [String] = [], workPath: String?
        var i = 1
        while i < raw.count {
            if raw[i] == "--work-dir" || raw[i] == "--media-root" {
                try require(i + 1 < raw.count, "Missing directory argument.")
                if raw[i] == "--work-dir" {
                    try require(workPath == nil, "Specify --work-dir once.")
                    workPath = raw[i + 1]
                } else { roots.append(raw[i + 1]) }
                i += 2
            } else {
                try require(!raw[i].hasPrefix("--"), "Unknown option: \(raw[i])")
                positional.append(raw[i]); i += 1
            }
        }
        guard let path = workPath else { throw ToolError(description: "Specify --work-dir and authorized --media-root directories.") }
        work = try Self.directory(path)
        mediaRoots = [work] + (try roots.map { try Self.directory($0) })
        arguments = positional
    }

    static func directory(_ path: String) throws -> URL {
        try require(path.hasPrefix("/"), "Use an absolute local directory.")
        let url = URL(fileURLWithPath: path).resolvingSymlinksInPath().standardizedFileURL
        try require(try url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory == true, "Not a directory: \(path)")
        return url
    }

    func inside(_ url: URL, _ root: URL) -> Bool {
        url.pathComponents.starts(with: root.pathComponents)
    }

    func input(_ path: String, media: Bool = false) throws -> URL {
        try require(path.hasPrefix("/"), "Use an absolute local file, not a URL: \(path)")
        let url = URL(fileURLWithPath: path).resolvingSymlinksInPath().standardizedFileURL
        try require((media ? mediaRoots : [work]).contains { inside(url, $0) }, "Input is outside the authorized directories: \(path)")
        try require(try url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true, "Input must be a regular file: \(path)")
        return url
    }

    func output(_ path: String) throws -> URL {
        try require(path.hasPrefix("/"), "Use an absolute output path.")
        let raw = URL(fileURLWithPath: path)
        let parent = try Self.directory(raw.deletingLastPathComponent().path)
        try require(inside(parent, work), "Output must be inside the authorized work directory.")
        let url = parent.appendingPathComponent(raw.lastPathComponent)
        try require((try? FileManager.default.attributesOfItem(atPath: url.path)) == nil,
                    "Output exists (including symlinks); use a new path.")
        return url
    }
}

func localAsset(_ url: URL) -> AVURLAsset {
    AVURLAsset(url: url, options: [
        AVURLAssetReferenceRestrictionsKey: NSNumber(value: AVAssetReferenceRestrictions.forbidAll.rawValue),
        AVURLAssetShouldSupportAliasDataReferencesKey: false,
    ])
}
