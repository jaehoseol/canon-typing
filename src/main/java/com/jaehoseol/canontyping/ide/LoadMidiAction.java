package com.jaehoseol.canontyping.ide;

import com.jaehoseol.canontyping.score.Score;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.project.DumbAware;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.Messages;
import org.jetbrains.annotations.NotNull;

import java.awt.Dialog;
import java.awt.FileDialog;
import java.awt.Frame;
import java.awt.KeyboardFocusManager;
import java.awt.Window;
import java.io.File;
import java.io.IOException;
import java.util.Locale;

/**
 * Tools > Canon Typing > Load MIDI Score...
 * 내장 편곡 대신 원하는 .mid 파일로 연주한다. 동시에 시작하는 음은 한 박자(화음)로 묶인다.
 *
 * 파일 선택창은 IntelliJ의 FileChooser 대신 JDK 기본 FileDialog를 쓴다.
 * (macOS/Windows에서는 OS 기본 파일 창이 뜨고, IntelliJ 플랫폼 API의 폐기·변경에 영향받지 않는다.)
 */
public final class LoadMidiAction extends AnAction implements DumbAware {
    private static final String TITLE = "Choose a MIDI File";

    @Override
    public void actionPerformed(@NotNull AnActionEvent e) {
        Project project = e.getProject();

        File file = chooseMidiFile();
        if (file == null) return; // 취소

        String name = file.getName().toLowerCase(Locale.ROOT);
        if (!name.endsWith(".mid") && !name.endsWith(".midi")) {
            Messages.showErrorDialog(project, "Please choose a .mid or .midi file.", "Canon Typing");
            return;
        }
        try {
            Score s = CanonTypingService.getInstance().loadMidi(file);
            Messages.showInfoMessage(project,
                    "Loaded \"" + s.name() + "\": " + s.size() + " beats (one per key press).",
                    "Canon Typing");
        } catch (IOException ex) {
            Messages.showErrorDialog(project, "Could not load the MIDI file:\n" + ex.getMessage(), "Canon Typing");
        }
    }

    /** 선택한 파일, 취소하면 null */
    private static File chooseMidiFile() {
        Window active = KeyboardFocusManager.getCurrentKeyboardFocusManager().getActiveWindow();
        FileDialog dialog;
        if (active instanceof Dialog d) {
            dialog = new FileDialog(d, TITLE, FileDialog.LOAD);
        } else {
            dialog = new FileDialog(active instanceof Frame f ? f : null, TITLE, FileDialog.LOAD);
        }
        // macOS: 필터가 적용된다. Windows: 필터 대신 패턴 문자열로 목록을 좁힌다. 어느 쪽이든 선택 후 확장자를 다시 검사한다.
        dialog.setFilenameFilter((dir, n) -> {
            String lower = n.toLowerCase(Locale.ROOT);
            return lower.endsWith(".mid") || lower.endsWith(".midi");
        });
        if (System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win")) {
            dialog.setFile("*.mid;*.midi");
        }
        dialog.setVisible(true); // 닫힐 때까지 기다린다
        String chosen = dialog.getFile();
        String dir = dialog.getDirectory();
        dialog.dispose();
        if (chosen == null || dir == null) return null;
        return new File(dir, chosen);
    }

    @Override
    public @NotNull ActionUpdateThread getActionUpdateThread() {
        return ActionUpdateThread.BGT;
    }
}
