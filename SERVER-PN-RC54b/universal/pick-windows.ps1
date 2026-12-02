param([ValidateSet('rom','output','preset-open','preset-save')][string]$Kind)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Windows.Forms
$owner=New-Object System.Windows.Forms.Form
$owner.TopMost=$true; $owner.ShowInTaskbar=$false; $owner.Opacity=0; $owner.Width=1; $owner.Height=1
$save=$Kind -eq 'output' -or $Kind -eq 'preset-save'
if($save){$picker=New-Object System.Windows.Forms.SaveFileDialog; $picker.OverwritePrompt=$true}else{$picker=New-Object System.Windows.Forms.OpenFileDialog; $picker.CheckFileExists=$true}
try {
 $picker.Title='PokéNexus - Seleziona file'
 if($Kind -eq 'preset-open'){$picker.Filter='File Randomizer (*.pnr;*.rnqs)|*.pnr;*.rnqs';$picker.DefaultExt='pnr'}elseif($Kind.StartsWith('preset')){$picker.Filter='Preset PokéRandoZX (*.rnqs)|*.rnqs';$picker.DefaultExt='rnqs'}else{$picker.Filter='ROM Pokémon (*.gb;*.gbc;*.gba;*.nds)|*.gb;*.gbc;*.gba;*.nds';$picker.AddExtension=$false}
 $picker.RestoreDirectory=$true
 $owner.Show(); $owner.Activate()
 if($picker.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK){[Console]::WriteLine($picker.FileName)}
} finally {$picker.Dispose();$owner.Dispose()}
