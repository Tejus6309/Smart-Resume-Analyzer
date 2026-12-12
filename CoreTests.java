import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Executable regression tests; no live database or HTTP server is required. */
public class CoreTests {
    private static int passed;
    private static final SkillExtractor EXTRACTOR = new SkillExtractor();
    private static final Matcher MATCHER = new Matcher();

    @FunctionalInterface
    interface Checked { void run() throws Exception; }

    private static void check(String name, boolean condition) {
        if (!condition) throw new AssertionError(name);
        System.out.println("PASS " + (++passed) + " " + name);
    }

    private static void rejects(String name, Class<? extends Exception> type, Checked action) throws Exception {
        try {
            action.run();
        } catch (Exception error) {
            check(name, type.isInstance(error));
            return;
        }
        throw new AssertionError(name + " did not reject invalid input");
    }

    private static Resume resume(String text) {
        return new Resume(1, "Demo Candidate", text, EXTRACTOR.extractSkills(text));
    }

    private static Job job(int id, String text) {
        return new Job(id, "Demo Role", "Demo Company", text, EXTRACTOR.extractSkills(text));
    }

    private static byte[] wordDocument(String xml) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(xml.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return bytes.toByteArray();
    }

    public static void main(String[] args) throws Exception {
        Path fixtures = Path.of(args[0]);

        check("Skill matching is case insensitive", EXTRACTOR.extractSkills("java JAVA sql").equals(Set.of("Java", "SQL")));
        check("Java and JavaScript are distinct", EXTRACTOR.extractSkills("JavaScript").equals(Set.of("JavaScript")));
        check("C, C++ and C# are distinct", EXTRACTOR.extractSkills("C++ C#").equals(Set.of("C++", "C#")));
        check("Multiword skills normalize whitespace", EXTRACTOR.extractSkills("Data\nStructures").equals(Set.of("Data Structures")));
        check("Unrecognized words are ignored", EXTRACTOR.extractSkills("astronomy").isEmpty());
        check("Empty input has no skills", EXTRACTOR.extractSkills("").isEmpty());
        check("Skills format in sorted order", SkillExtractor.formatSkills(Set.of("SQL", "Java")).equals("Java, SQL"));
        check("Empty skill sets have a readable label", SkillExtractor.formatSkills(Set.of()).equals("(none)"));

        Resume candidate = resume("Java Git");
        Job partial = job(1, "Java SQL Git");
        MatchResult result = MATCHER.match(candidate, partial);
        check("Partial score rounds to 66.67%", MatchResult.formatPercentage(result.getMatchPercentage()).equals("66.67%"));
        check("Matched skills are the intersection", result.getMatchedSkills().equals(Set.of("Java", "Git")));
        check("Missing skills are the difference", result.getMissingSkills().equals(Set.of("SQL")));
        check("Partial match recommendation", result.getRecommendation().startsWith("Consider applying"));
        MatchResult complete = MATCHER.match(candidate, job(2, "Java Git"));
        check("Complete match is 100%", complete.getMatchPercentage() == 100.0);
        check("Complete match recommends applying", complete.getRecommendation().startsWith("Apply."));
        MatchResult zero = MATCHER.match(candidate, job(3, "Python"));
        check("No overlap is zero percent", zero.getMatchPercentage() == 0.0);
        check("Zero match identifies improvement", zero.getRecommendation().startsWith("Address the missing skills"));
        MatchResult unknown = MATCHER.match(candidate, job(4, "astronomy"));
        check("No known requirements returns N/A", unknown.getMatchPercentage() == null && MatchResult.formatPercentage(null).equals("N/A"));
        check("Unknown score recommends manual review", unknown.getRecommendation().startsWith("Review"));
        var ranked = MATCHER.rank(candidate, new ArrayList<>(List.of(job(4, "astronomy"), job(3, "Python"), partial, job(2, "Java Git"))));
        check("Rank orders score descending and N/A last", ranked.stream().map(r -> r.getJob().getJobId()).toList().equals(List.of(2, 1, 3, 4)));
        check("Rank handles an empty list", MATCHER.rank(candidate, new ArrayList<>()).isEmpty());
        result.getMatchedSkills().clear();
        candidate.getSkills().clear();
        partial.getRequiredSkills().clear();
        check("Domain collections are defensively copied", result.getMatchedSkills().size() == 2 && candidate.getSkills().size() == 2 && partial.getRequiredSkills().size() == 3);
        check("Text report includes score and calculation", result.generateSummary().contains("(2 / 3) x 100 = 66.67%"));
        check("Text report includes recommendation", result.generateSummary().contains(result.getRecommendation()));

        check("Form parser decodes spaces, Unicode and punctuation", WebMain.parseForm("name=Ren%C3%A9+A%26B&text=C%2B%2B").equals(Map.of("name", "René A&B", "text", "C++")));
        check("Empty form is supported", WebMain.parseForm("").isEmpty());
        rejects("Malformed URL encoding rejected", IllegalArgumentException.class, () -> WebMain.parseForm("name=%GG"));
        rejects("Duplicate form keys rejected", IllegalArgumentException.class, () -> WebMain.parseForm("name=A&name=B"));
        rejects("Missing equals sign rejected", IllegalArgumentException.class, () -> WebMain.parseForm("name"));
        rejects("Empty form key rejected", IllegalArgumentException.class, () -> WebMain.parseForm("=value"));
        check("Required text trims surrounding whitespace", WebMain.required(Map.of("title", " Java "), "title", "Title", 10).equals("Java"));
        rejects("Blank required field rejected", IllegalArgumentException.class, () -> WebMain.required(Map.of("title", " "), "title", "Title", 10));
        rejects("Missing required field rejected", IllegalArgumentException.class, () -> WebMain.required(Map.of(), "title", "Title", 10));
        rejects("Overlong required field rejected", IllegalArgumentException.class, () -> WebMain.required(Map.of("title", "long"), "title", "Title", 3));
        check("Saved ID must be canonical and positive", WebMain.savedId("1") == 1 && WebMain.savedId("-1") == 0 && WebMain.savedId("01") == 0 && WebMain.savedId("2147483648") == 0 && WebMain.savedId("abc") == 0);
        check("JSON escapes user-supplied quotes and control characters", WebMain.json("a\"b\nc\\d").equals("\"a\\\"b\\u000ac\\\\d\""));

        LoginService login = new LoginService(new DatabaseManager());
        rejects("Invalid username rejected before database access", IllegalArgumentException.class, () -> login.authenticate("bad user", "Password123", true));
        rejects("Short password rejected before database access", IllegalArgumentException.class, () -> login.authenticate("tester", "short", true));
        rejects("Whitespace-only password rejected", IllegalArgumentException.class, () -> login.authenticate("tester", "        ", true));
        check("MySQL Connector/J is present", Class.forName("com.mysql.cj.jdbc.Driver") != null);
        rejects("Invalid database name rejected before connection", SQLException.class, () -> DatabaseManager.connectTo("invalid;name"));

        ResumeFileReader reader = new ResumeFileReader();
        check("PDF fixture extracts text", !reader.read(Files.readAllBytes(fixtures.resolve("sample.pdf")), "pdf").isBlank());
        check("DOCX fixture extracts text", !reader.read(Files.readAllBytes(fixtures.resolve("sample.docx")), "docx").isBlank());
        rejects("Corrupt PDF rejected", IOException.class, () -> reader.read("not a pdf".getBytes(StandardCharsets.UTF_8), "pdf"));
        rejects("Corrupt DOCX rejected", IOException.class, () -> reader.read("not a docx".getBytes(StandardCharsets.UTF_8), "docx"));
        rejects("Empty file rejected", IOException.class, () -> reader.read(new byte[0], "pdf"));
        rejects("Oversized file rejected", IOException.class, () -> reader.read(new byte[ResumeFileReader.MAX_BYTES + 1], "docx"));
        rejects("Unsupported format rejected", IOException.class, () -> reader.read(new byte[]{1}, "txt"));
        byte[] maliciousXml = wordDocument("<!DOCTYPE x [<!ENTITY example SYSTEM 'file:///not-a-real-file'>]><x>&example;</x>");
        rejects("DOCX external entity declarations rejected", IOException.class, () -> reader.read(maliciousXml, "docx"));
        byte[] emptyXml = wordDocument("<w:document xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'><w:body/></w:document>");
        rejects("DOCX with no selectable text rejected", IOException.class, () -> reader.read(emptyXml, "docx"));

        ReportManager reports = new ReportManager();
        Path first = reports.export(result, 1);
        Path second = reports.export(result, 1);
        check("Reports append within the same run", first.equals(second) && Files.readString(first).split("Candidate Name:").length == 3);
        check("Standalone reports are unique", !reports.exportStandalone("Demo").equals(reports.exportStandalone("Demo")));
        check("Report includes recommendation", Files.readString(first).contains(result.getRecommendation()));
        System.out.println("All " + passed + " Java core tests passed.");
    }
}
