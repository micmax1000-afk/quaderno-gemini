package it.privato.quaderno.gemini.updater;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Logica pura dell'aggiornamento, adattata dai test di Ascolta (Fase 1). */
public class UpdateLogicTest {

    private static final String JSON =
            "{\"tag_name\":\"v1.1.0-b1020\",\"name\":\"Quaderno Gemini 1.1.0 (build 1020)\",\"body\":\"Novità\","
                    + "\"assets\":[{\"name\":\"notes.txt\",\"browser_download_url\":\"https://x/notes.txt\",\"size\":10},"
                    + "{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"https://x/quaderno-gemini.apk\",\"size\":8765432}]}";

    @Test
    public void numeroDiBuildDalTag() {
        assertEquals(Integer.valueOf(1020), UpdateLogic.codeFromTag("v1.1.0-b1020"));
        assertEquals(Integer.valueOf(1019), UpdateLogic.codeFromTag(" v1.0.0-b1019 "));
        assertNull(UpdateLogic.codeFromTag("v1.3.0"));
        assertNull(UpdateLogic.codeFromTag("v1.3.0-beta"));
        assertNull(UpdateLogic.codeFromTag(null));
    }

    @Test
    public void leggeLaRelease() {
        UpdateLogic.Release r = UpdateLogic.parseRelease(JSON);
        assertNotNull(r);
        assertEquals(1020, r.code);
        assertEquals("v1.1.0-b1020", r.tag);
        assertEquals("Quaderno Gemini 1.1.0 (build 1020)", r.name);
        assertEquals("https://x/quaderno-gemini.apk", r.apkUrl);
        assertEquals(8765432L, r.size);
        assertEquals("Novità", r.notes);
    }

    @Test
    public void senzaApkONumeroNonCeAggiornamento() {
        assertNull(UpdateLogic.parseRelease("{\"tag_name\":\"v1-b5\",\"assets\":[]}"));
        assertNull(UpdateLogic.parseRelease(
                "{\"tag_name\":\"v1\",\"assets\":[{\"name\":\"a.apk\",\"browser_download_url\":\"u\"}]}"));
        assertNull(UpdateLogic.parseRelease("non è json"));
    }

    @Test
    public void confrontoVersioni() {
        UpdateLogic.Release r = UpdateLogic.parseRelease(JSON);
        assertTrue(UpdateLogic.isNewer(r, 1019));
        assertFalse(UpdateLogic.isNewer(r, 1020));
        assertFalse(UpdateLogic.isNewer(r, 2000));
        assertFalse(UpdateLogic.isNewer(null, 1));
    }

    @Test
    public void sceglieLaBuildPiuNuova() {
        String list = "["
                + "{\"tag_name\":\"v1.0.0-b1019\",\"prerelease\":false,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u1\"}]},"
                + "{\"tag_name\":\"v1.1.0-b1020\",\"prerelease\":false,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u2\"}]}"
                + "]";
        UpdateLogic.Release best = UpdateLogic.pickBest(list);
        assertNotNull(best);
        assertEquals(1020, best.code);
        assertNull(UpdateLogic.pickBest("[]"));
        assertNull(UpdateLogic.pickBest("non è json"));
    }

    @Test
    public void leVersioniProvaNonSiPropongonoMai() {
        // prerelease «prova» più nuova della stabile: si propone la stabile
        String list = "["
                + "{\"tag_name\":\"v1.4.0-prova-b1100\",\"prerelease\":true,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u1\"}]},"
                + "{\"tag_name\":\"v1.1.0-b1020\",\"prerelease\":false,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u2\"}]}"
                + "]";
        UpdateLogic.Release best = UpdateLogic.pickBest(list);
        assertNotNull(best);
        assertEquals(1020, best.code);
        // anche se per errore non fosse marcata prerelease, il tag «prova» basta a escluderla
        String soloProva = "["
                + "{\"tag_name\":\"v1.4.0-prova-b1100\",\"prerelease\":false,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u1\"}]}"
                + "]";
        assertNull(UpdateLogic.pickBest(soloProva));
        assertTrue(UpdateLogic.isProva("v1.4.0-prova-b1100"));
        assertFalse(UpdateLogic.isProva("v1.1.0-b1020"));
    }

    @Test
    public void bozzeEPrereleaseEscluse() {
        String list = "["
                + "{\"tag_name\":\"v1.5.0-b1200\",\"draft\":true,\"prerelease\":false,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u1\"}]},"
                + "{\"tag_name\":\"v1.4.0-b1100\",\"draft\":false,\"prerelease\":true,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u2\"}]},"
                + "{\"tag_name\":\"v1.1.0-b1020\",\"draft\":false,\"prerelease\":false,\"assets\":[{\"name\":\"quaderno-gemini.apk\",\"browser_download_url\":\"u3\"}]}"
                + "]";
        UpdateLogic.Release best = UpdateLogic.pickBest(list);
        assertNotNull(best);
        assertEquals(1020, best.code);
    }
}
