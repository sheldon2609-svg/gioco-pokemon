import com.dabomstew.pkrandom.*;
import com.dabomstew.pkrandom.romhandlers.*;
import com.dabomstew.pkrandom.pokemon.Trainer;
import com.dabomstew.pkrandom.pokemon.TrainerPokemon;
import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import javax.swing.*;
import javax.swing.filechooser.FileNameExtensionFilter;
import java.awt.*;

// Adapter for the original ZX 4.6.1 engine. No ROM data is bundled.
public class NexusZX {
    static RomHandler.Factory[] factories() { return new RomHandler.Factory[]{new Gen1RomHandler.Factory(),new Gen2RomHandler.Factory(),new Gen3RomHandler.Factory(),new Gen4RomHandler.Factory(),new Gen5RomHandler.Factory()}; }
    static long seed(String s) throws Exception { try{return Long.parseLong(s.trim());}catch(NumberFormatException e){return java.nio.ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(s.trim().getBytes(StandardCharsets.UTF_8))).getLong();} }
    static RomHandler load(Path p) throws Exception {
        if(!Files.isRegularFile(p)) throw new IOException("ROM non trovata");
        for(RomHandler.Factory f:factories()) if(f.isLoadable(p.toString())) {
            RomHandler h=f.create(RandomSource.instance());
            if(!h.loadRom(p.toString())) throw new IOException("Caricamento ROM fallito");
            if(!h.isRomValid()) throw new IOException("ROM non riconosciuta come originale valida da ZX. Non usare hack/Expansion con questo motore.");
            return h;
        }
        throw new IOException("ROM non supportata (solo generazioni 1-5).");
    }
    static String extension(int gen,Path input) {if(gen>=4)return ".nds";if(gen==3)return ".gba";return input.toString().toLowerCase(Locale.ROOT).endsWith(".gbc")?".gbc":".gb";}
    // Export level-only trainer data from the randomized handler. Never infer the story order.
    static String bossCatalog(RomHandler h,Path rom) throws Exception {
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        try(InputStream in=Files.newInputStream(rom)){byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)sha.update(buf,0,n);}
        String hash=HexFormat.of().formatHex(sha.digest());
        StringJoiner rows=new StringJoiner(",","[","]");int i=0;
        for(Trainer t:h.getTrainers()){
            i++;if(t.pokemon==null||t.pokemon.isEmpty()||t.pokemon.size()>6)continue;
            StringJoiner levels=new StringJoiner(",","[","]");boolean valid=true;
            for(TrainerPokemon p:t.pokemon){if(p.level<1||p.level>100){valid=false;break;}levels.add(Integer.toString(p.level));}
            if(!valid)continue;
            String name=t.fullDisplayName!=null&&!t.fullDisplayName.isBlank()?t.fullDisplayName:t.name!=null&&!t.name.isBlank()?t.name:"Allenatore "+i;
            rows.add("{\"id\":"+NexusControls.q("trainer-"+i)+",\"name\":"+NexusControls.q(name)+",\"tag\":"+NexusControls.q(t.tag==null?"":t.tag)+",\"levels\":"+levels+",\"boss\":"+t.isBoss()+",\"important\":"+t.isImportant()+"}");
        }
        return "{\"version\":1,\"romHash\":"+NexusControls.q(hash)+",\"game\":"+NexusControls.q(h.getROMName())+",\"trainers\":"+rows+"}";
    }
    static String run(Path input,Path preset,Path output,String seedText) throws Exception {
        if(seedText.trim().isEmpty())throw new IOException("Seed mancante");
        input=input.toRealPath(); preset=preset.toRealPath(); output=output.toAbsolutePath().normalize();
        if(Files.exists(output)||Files.exists(Paths.get(output+".log"))||Files.exists(Paths.get(output+".bosses.json")))throw new IOException("Scegli un nome nuovo: nessuna sovrascrittura.");
        RomHandler h=load(input);
        if(!output.toString().toLowerCase(Locale.ROOT).endsWith(extension(h.generationOfPokemon(),input)))throw new IOException("Estensione di output errata: "+extension(h.generationOfPokemon(),input));
        Settings s; try(FileInputStream in=new FileInputStream(preset.toFile())){s=Settings.read(in);}
        s.setCustomNames(FileFunctions.getCustomNames());
        Settings.TweakForROMFeedback feedback=s.tweakForRom(h);
        if(feedback.isChangedStarter())throw new IOException("Starter incompatibili: salva un preset specifico per questa ROM in ZX.");
        s.setRomName(h.getROMName());
        long n=seed(seedText); Path temp=Files.createTempDirectory(output.getParent(),"pokenexus-");
        Path rom=temp.resolve("result"+extension(h.generationOfPokemon(),input)); Path log=temp.resolve("result.log");
        try {
            int checkValue;
            try(PrintStream ps=new PrintStream(s.isRaceMode()?OutputStream.nullOutputStream():Files.newOutputStream(log),false,"UTF-8")) {
                ps.println("PokéNexus / ZX 4.6.1 | seed numerico: "+n); ps.println("ROM: "+h.getROMName()+" | "+h.getROMCode());
                checkValue=new Randomizer(s,h,ResourceBundle.getBundle("com/dabomstew/pkrandom/newgui/Bundle"),false).randomize(rom.toString(),ps,n);
                if(ps.checkError())throw new IOException("Scrittura log fallita");
            }
            if(!Files.isRegularFile(rom)||Files.size(rom)==0)throw new IOException("ZX non ha prodotto una ROM.");
            Files.move(rom,output); if(!s.isRaceMode())Files.move(log,Paths.get(output+".log"));
            String catalogMessage="";
            if(!s.isRaceMode())try {Files.writeString(Paths.get(output+".bosses.json"),bossCatalog(h,output),StandardCharsets.UTF_8,StandardOpenOption.CREATE_NEW);catalogMessage=" | Catalogo livelli: "+output+".bosses.json";}catch(Exception e){catalogMessage=" | ROM generata, catalogo livelli non disponibile: "+e.getMessage();}
            else catalogMessage=" | Race mode: catalogo livelli non esportato";
            return h.getROMName()+" | seed "+n+" | check "+String.format("%08X",checkValue)+" | "+output+catalogMessage;
        } finally {Files.deleteIfExists(rom);Files.deleteIfExists(log);Files.deleteIfExists(temp);}
    }
    static void choose(JTextField field,boolean save,String... exts){JFileChooser c=new JFileChooser();c.setFileFilter(new FileNameExtensionFilter(String.join(", ",exts),exts));int answer=save?c.showSaveDialog(null):c.showOpenDialog(null);if(answer==JFileChooser.APPROVE_OPTION)field.setText(c.getSelectedFile().getAbsolutePath());}
    static JPanel row(String label,JTextField f,Runnable browse){JPanel p=new JPanel(new BorderLayout(8,5));JLabel l=new JLabel(label);l.setPreferredSize(new Dimension(95,25));p.add(l,BorderLayout.WEST);p.add(f,BorderLayout.CENTER);if(browse!=null){JButton b=new JButton("Sfoglia");b.addActionListener(e->browse.run());p.add(b,BorderLayout.EAST);}return p;}
    static void gui(){JFrame f=new JFrame("PokéNexus | ZX - randomizzazione con seed");f.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE); JPanel p=new JPanel();p.setBorder(BorderFactory.createEmptyBorder(15,15,15,15));p.setLayout(new BoxLayout(p,BoxLayout.Y_AXIS));JTextField rom=new JTextField(),preset=new JTextField(),out=new JTextField(),seed=new JTextField(UUID.randomUUID().toString());
        p.add(new JLabel("ROM originale Gen 1–5 + preset .rnqs salvato in ZX"));p.add(row("ROM",rom,()->choose(rom,false,"gb","gbc","gba","nds")));p.add(row("Preset",preset,()->choose(preset,false,"rnqs")));p.add(row("Output",out,()->choose(out,true,"gb","gbc","gba","nds")));p.add(row("Seed",seed,null));p.add(new JLabel("Inserisci l'estensione corretta nel nome di output. La ROM originale resta intatta."));JButton go=new JButton("Genera ROM");JTextArea status=new JTextArea(5,45);status.setLineWrap(true);status.setEditable(false);p.add(go);p.add(new JScrollPane(status));go.addActionListener(e->{go.setEnabled(false);status.setText("Randomizzazione in corso...");final String a=rom.getText(),b=preset.getText(),c=out.getText(),d=seed.getText();new SwingWorker<String,Void>(){protected String doInBackground()throws Exception{return NexusZX.run(Paths.get(a),Paths.get(b),Paths.get(c),d);}protected void done(){try{status.setText("Completato: "+get());}catch(Exception ex){status.setText("Errore: "+(ex.getCause()==null?ex:ex.getCause()));}go.setEnabled(true);}}.execute();});f.setContentPane(p);f.pack();f.setLocationRelativeTo(null);f.setVisible(true);}
    public static void main(String[] args)throws Exception {if(args.length==2&&args[0].equals("--seed")){System.out.println(seed(args[1]));return;}if(args.length==2&&args[0].equals("--inspect")){RomHandler h=load(Paths.get(args[1]).toAbsolutePath());System.out.println(h.getROMName()+" | gen "+h.generationOfPokemon());return;}if(args.length==5&&args[0].equals("--run")){System.out.println(run(Paths.get(args[1]),Paths.get(args[2]),Paths.get(args[3]),args[4]));return;}SwingUtilities.invokeLater(NexusZX::gui);}
}
